import {
  getActiveSubscription,
  updateSubscription,
} from "../models/subscription.server.js";
import { recordUninstall } from "../models/installation.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { withRetry } from "../utils/retry.js";
import { ShopifyUserError, ShopifyApiError } from "../errors/billing.errors.js";
import {
  BILLING_EVENTS,
  SUBSCRIPTION_STATUS,
} from "../constants/billing.constants.js";

const APP_SUBSCRIPTION_CANCEL = `#graphql
  mutation AppSubscriptionCancel($id: ID!, $prorate: Boolean) {
    appSubscriptionCancel(id: $id, prorate: $prorate) {
      userErrors { field message }
      appSubscription { id status }
    }
  }
`;

/**
 * Cancel the active subscription for a shop via Shopify API.
 *
 * @param {{
 *   admin: import("@shopify/shopify-app-remix/server").AdminApiContext,
 *   session: import("@shopify/shopify-api").Session,
 *   prorate?: boolean
 * }} params
 */
export async function cancelSubscription({ admin, session, prorate = true }) {
  const shop = session.shop;
  const subscription = await getActiveSubscription(shop);

  if (!subscription) return; // nothing to cancel

  await withRetry(async () => {
    const res = await admin.graphql(APP_SUBSCRIPTION_CANCEL, {
      variables: { id: subscription.shopifySubscriptionId, prorate },
    });
    const json = await res.json();
    if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));

    const { userErrors } = json.data.appSubscriptionCancel;
    if (userErrors?.length) throw new ShopifyUserError(userErrors);
  });

  const cancelledAt = new Date();

  // When prorate:false, merchant keeps access until period end.
  // Ensure currentPeriodEnd is set so the billing guard + UI can show access expiry.
  // If it's already set (normal case), keep it. If somehow null, calculate from interval.
  let currentPeriodEnd = subscription.currentPeriodEnd ?? null;
  if (!prorate && !currentPeriodEnd) {
    const intervalDays = subscription.interval === "ANNUAL" ? 365 : 30;
    currentPeriodEnd = new Date(cancelledAt.getTime() + intervalDays * 86_400_000);
  }

  await updateSubscription(subscription.id, {
    status: SUBSCRIPTION_STATUS.CANCELLED,
    cancelledAt,
    ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
  });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.SUBSCRIPTION_CANCELLED,
    payload: {
      shopifySubscriptionId: subscription.shopifySubscriptionId,
      planId: subscription.planId,
      prorate,
    },
    sessionId: session.id,
    subscriptionId: subscription.id,
  });
}

/**
 * Handle app uninstall: cancel subscription + mark installation inactive.
 * Called from the APP_UNINSTALLED webhook — no admin API session available there,
 * so we only update our DB.
 *
 * @param {{ shop: string }} params
 */
export async function handleUninstall({ shop }) {
  await recordUninstall(shop);

  // Mark all non-cancelled subscriptions cancelled in our DB
  // (Shopify already cancelled them server-side on uninstall)
  const { cancelShopSubscriptions } = await import(
    "../models/subscription.server.js"
  );
  await cancelShopSubscriptions(shop);

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.APP_UNINSTALLED,
    payload: { uninstalledAt: new Date().toISOString() },
    source: "webhook",
  });
}