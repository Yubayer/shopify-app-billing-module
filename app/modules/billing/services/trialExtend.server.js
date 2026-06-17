/**
 * ─── Trial Extension Service ──────────────────────────────────────────────────
 * Extends the trial period of an existing app subscription via Shopify's
 * appSubscriptionTrialExtend mutation (Admin GraphQL, 2026-04+).
 *
 * Docs: https://shopify.dev/docs/api/admin-graphql/latest/mutations/appSubscriptionTrialExtend
 *
 * Typically called from the billing admin dashboard (support / goodwill
 * extension) using an `unauthenticated.admin(shop)` client, since the admin
 * dashboard request isn't a Shopify-embedded request. Can also be called from
 * an authenticated app route if you want merchants to self-extend.
 */

import { getSubscriptionById, updateSubscription } from "../models/subscription.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { withRetry } from "../utils/retry.js";
import {
  ShopifyUserError,
  ShopifyApiError,
  InvalidTrialExtensionError,
} from "../errors/billing.errors.js";
import { BILLING_EVENTS } from "../constants/billing.constants.js";

const APP_SUBSCRIPTION_TRIAL_EXTEND = `#graphql
  mutation AppSubscriptionTrialExtend($id: ID!, $days: Int!) {
    appSubscriptionTrialExtend(id: $id, days: $days) {
      userErrors { field message code }
      appSubscription { id status trialDays createdAt }
    }
  }
`;

/**
 * Extend the trial period of an existing subscription.
 *
 * @param {{
 *   admin: object,            Admin API client (authenticate.admin or unauthenticated.admin)
 *   shop: string,
 *   subscriptionId: string,   internal DB id (BillingSubscription.id)
 *   days: number,             1–1000 (Shopify's allowed range)
 * }} params
 * @returns {Promise<{ trialEndsAt: Date, trialDays: number }>}
 */
export async function extendTrial({ admin, shop, subscriptionId, days }) {
  if (!Number.isInteger(days) || days < 1 || days > 1000) {
    throw new InvalidTrialExtensionError(days);
  }

  const subscription = await getSubscriptionById(subscriptionId);
  if (!subscription) {
    throw new Error(`Subscription not found: ${subscriptionId}`);
  }
  if (!subscription.shopifySubscriptionId) {
    throw new Error(
      "Subscription has no shopifySubscriptionId — cannot extend trial on a free plan."
    );
  }

  const result = await withRetry(async () => {
    const res = await admin.graphql(APP_SUBSCRIPTION_TRIAL_EXTEND, {
      variables: { id: subscription.shopifySubscriptionId, days },
    });
    const json = await res.json();
    if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));

    const { userErrors, appSubscription } = json.data.appSubscriptionTrialExtend;
    if (userErrors?.length) throw new ShopifyUserError(userErrors);

    return appSubscription;
  });

  // Use Shopify's own trialDays + createdAt as the source of truth instead of
  // doing our own date arithmetic — avoids drift if Shopify's extension
  // behavior changes (e.g. extends from original trial end vs. today).
  const trialEndsAt = new Date(
    new Date(result.createdAt).getTime() + result.trialDays * 86_400_000
  );

  await updateSubscription(subscription.id, { trialEndsAt });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.TRIAL_EXTENDED,
    payload: {
      shopifySubscriptionId: subscription.shopifySubscriptionId,
      daysAdded: days,
      newTrialDays: result.trialDays,
      newTrialEndsAt: trialEndsAt.toISOString(),
    },
    subscriptionId: subscription.id,
    source: "app",
  });

  return { trialEndsAt, trialDays: result.trialDays };
}
