/**
 * ─── Cap Amount Update Service ────────────────────────────────────────────────
 * Updates the capped amount on a usage-based subscription line item.
 * Shopify requires merchant approval — returns a confirmation URL.
 *
 * Docs: https://shopify.dev/docs/api/admin-graphql/latest/mutations/appSubscriptionLineItemUpdate
 *
 * IMPORTANT: The `id` must be the AppSubscriptionLineItem GID, NOT the
 * AppSubscription GID. This is stored in subscription.metadata.usageLineItemId
 * after the webhook handler fetches it on activation.
 */

import { withRetry } from "../utils/retry.js";
import { toShopifyMoney } from "../utils/money.js";
import { ShopifyUserError, ShopifyApiError } from "../errors/billing.errors.js";
import { getSubscriptionById } from "../models/subscription.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { BILLING_EVENTS } from "../constants/billing.constants.js";

const APP_SUBSCRIPTION_LINE_ITEM_UPDATE = `#graphql
  mutation AppSubscriptionLineItemUpdate($id: ID!, $cappedAmount: MoneyInput!) {
    appSubscriptionLineItemUpdate(id: $id, cappedAmount: $cappedAmount) {
      userErrors { field message }
      confirmationUrl
      appSubscription { id status }
    }
  }
`;

/**
 * Update the capped amount for a usage subscription.
 * Returns the confirmation URL that must be sent to the merchant for approval.
 *
 * @param {{
 *   admin: object,
 *   shop: string,
 *   subscriptionId: string,   internal DB id
 *   newCapCents: number,       new cap in USD cents
 * }} params
 * @returns {Promise<{ confirmationUrl: string }>}
 */
export async function updateCappedAmount({ admin, shop, subscriptionId, newCapCents }) {
  const subscription = await getSubscriptionById(subscriptionId);

  if (!subscription) {
    throw new Error(`Subscription not found: ${subscriptionId}`);
  }

  const usageLineItemId = subscription.metadata?.usageLineItemId;
  if (!usageLineItemId) {
    throw new Error(
      "Usage line item ID not found on subscription. " +
      "The subscription must be ACTIVE and the webhook handler must have saved usageLineItemId."
    );
  }

  const result = await withRetry(async () => {
    const res = await admin.graphql(APP_SUBSCRIPTION_LINE_ITEM_UPDATE, {
      variables: {
        id: usageLineItemId,
        cappedAmount: toShopifyMoney(newCapCents),
      },
    });
    const json = await res.json();
    if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));

    const { userErrors, confirmationUrl } =
      json.data.appSubscriptionLineItemUpdate;
    if (userErrors?.length) throw new ShopifyUserError(userErrors);

    return { confirmationUrl };
  });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.SUBSCRIPTION_UPDATED,
    payload: {
      action: "CAP_UPDATE_REQUESTED",
      subscriptionId,
      usageLineItemId,
      newCapCents,
      confirmationUrl: result.confirmationUrl,
    },
    subscriptionId,
    source: "app",
  });

  return result;
}
