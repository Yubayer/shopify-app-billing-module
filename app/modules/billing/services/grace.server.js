import { updateSubscription } from "../models/subscription.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { BILLING_EVENTS, GRACE_PERIOD_DAYS } from "../constants/billing.constants.js";
import { BILLING_CONFIG } from "../config/billing.config.js";

/**
 * Start grace period when Shopify freezes a subscription due to payment failure.
 * Sets gracePeriodEndsAt so the guard continues to allow access.
 *
 * @param {{
 *   subscriptionId: string,
 *   shop: string,
 *   shopifySubscriptionId: string,
 *   graceDays?: number
 * }} params
 */
export async function startGracePeriod({
  subscriptionId,
  shop,
  shopifySubscriptionId,
  graceDays = BILLING_CONFIG.gracePeriodDays ?? GRACE_PERIOD_DAYS,
}) {
  const gracePeriodEndsAt = new Date(
    Date.now() + graceDays * 86_400_000
  );

  await updateSubscription(subscriptionId, {
    gracePeriodEndsAt,
    dunningStartedAt: new Date(),
  });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.GRACE_PERIOD_STARTED,
    payload: {
      shopifySubscriptionId,
      gracePeriodEndsAt: gracePeriodEndsAt.toISOString(),
      graceDays,
    },
    subscriptionId,
    source: "webhook",
  });

  return gracePeriodEndsAt;
}

/**
 * End grace period (payment recovered or access finally blocked).
 * @param {{ subscriptionId: string, shop: string }} params
 */
export async function endGracePeriod({ subscriptionId, shop }) {
  await updateSubscription(subscriptionId, {
    gracePeriodEndsAt: null,
    dunningStartedAt: null,
  });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.GRACE_PERIOD_ENDED,
    payload: { resolvedAt: new Date().toISOString() },
    subscriptionId,
    source: "webhook",
  });
}

/**
 * Check whether a shop is still within its grace period.
 * @param {import("@prisma/client").BillingSubscription} subscription
 * @returns {boolean}
 */
export function isInGracePeriod(subscription) {
  if (!subscription.gracePeriodEndsAt) return false;
  return subscription.gracePeriodEndsAt > new Date();
}
