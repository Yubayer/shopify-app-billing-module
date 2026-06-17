import { deduplicateWebhook } from "../../utils/webhook.dedup.server.js";
import {
  getSubscriptionByShopifyId,
  updateSubscription,
  dismissSubscriptionNotice,
} from "../../models/subscription.server.js";
import { writeAuditLog } from "../../models/audit.server.js";
import { startGracePeriod, endGracePeriod } from "../../services/grace.server.js";
import { toCents } from "../../utils/money.js";
import {
  BILLING_EVENTS,
  SUBSCRIPTION_STATUS,
} from "../../constants/billing.constants.js";
import { DuplicateWebhookError } from "../../errors/billing.errors.js";

/**
 * Fetch usage line item ID from Shopify for a given subscription GID.
 * Required for appUsageRecordCreate — the line item ID is NOT in the webhook payload.
 *
 * Uses currentAppInstallation.activeSubscriptions.lineItems per official docs:
 * https://shopify.dev/docs/api/admin-graphql/latest/queries/currentappinstallation
 *
 * @param {object} admin
 * @param {string} shopifySubscriptionId  gid://shopify/AppSubscription/…
 * @returns {Promise<string|null>}  usage line item GID or null
 */
async function fetchUsageLineItemId(admin, shopifySubscriptionId) {
  try {
    const res = await admin.graphql(`#graphql
      query GetActiveSubscriptionLineItems {
        currentAppInstallation {
          activeSubscriptions {
            id
            lineItems {
              id
              plan {
                pricingDetails {
                  __typename
                }
              }
            }
          }
        }
      }
    `);
    const json = await res.json();
    const subs = json.data?.currentAppInstallation?.activeSubscriptions ?? [];

    // Find the matching subscription by GID
    const matchedSub = subs.find((s) => s.id === shopifySubscriptionId);
    if (!matchedSub) return null;

    // Find the usage line item (AppUsagePricing type)
    const usageItem = matchedSub.lineItems.find(
      (li) => li.plan?.pricingDetails?.__typename === "AppUsagePricing"
    );
    return usageItem?.id ?? null;
  } catch (err) {
    console.error("[billing webhook] fetchUsageLineItemId error:", err.message);
    return null;
  }
}

/**
 * Handle APP_SUBSCRIPTIONS_UPDATE webhook.
 *
 * Confirmed Shopify payload structure (2026-04):
 * {
 *   app_subscription: {
 *     admin_graphql_api_id: "gid://shopify/AppSubscription/123",
 *     name: "Growth",
 *     status: "ACTIVE" | "CANCELLED" | "FROZEN" | "EXPIRED" | "PENDING" | "DECLINED",
 *     currency: "USD",
 *     price: "29.00",
 *     capped_amount: "500.0" | null,
 *     interval: "every_30_days" | "annual",
 *     created_at: "...",
 *     updated_at: "...",
 *   }
 * }
 *
 * NOTE: Shopify sends 2 webhooks on upgrade/downgrade:
 *   1. Old subscription → CANCELLED
 *   2. New subscription → ACTIVE
 * Both are handled correctly here.
 *
 * @param {{ shop: string, payload: object, webhookId: string, admin?: object }} params
 */
export async function handleSubscriptionUpdate({ shop, payload, webhookId, admin }) {
  // Deduplicate
  try {
    await deduplicateWebhook({
      shopifyId: webhookId,
      topic: "app_subscriptions/update",
      shop,
    });
  } catch (err) {
    if (err instanceof DuplicateWebhookError) return;
    throw err;
  }

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.WEBHOOK_RECEIVED,
    payload: { topic: "app_subscriptions/update", webhookId },
    source: "webhook",
  });

  // ── Extract from confirmed payload structure ───────────────────────────────
  const sub = payload.app_subscription;
  if (!sub) {
    console.error("[billing webhook] Missing app_subscription in payload");
    return;
  }

  const shopifySubscriptionId = sub.admin_graphql_api_id;
  if (!shopifySubscriptionId) {
    console.error("[billing webhook] Missing admin_graphql_api_id");
    return;
  }

  const newStatus = sub.status?.toUpperCase();

  const subscription = await getSubscriptionByShopifyId(shopifySubscriptionId);
  if (!subscription) {
    // Race condition — webhook beat the action response, that's fine
    console.warn("[billing webhook] Subscription not in DB yet:", shopifySubscriptionId);
    return;
  }

  const previousStatus = subscription.status;

  // ── Build update data ─────────────────────────────────────────────────────
  /** @type {Record<string, unknown>} */
  const updateData = { status: newStatus };

  // Set currentPeriodStart + currentPeriodEnd when subscription first activates
  if (newStatus === SUBSCRIPTION_STATUS.ACTIVE && !subscription.currentPeriodStart) {
    const start = new Date();
    updateData.currentPeriodStart = start;
    // Calculate period end based on interval
    const intervalDays = subscription.interval === "ANNUAL" ? 365 : 30;
    updateData.currentPeriodEnd = new Date(start.getTime() + intervalDays * 86_400_000);
  }

  if (newStatus === SUBSCRIPTION_STATUS.CANCELLED && !subscription.cancelledAt) {
    updateData.cancelledAt = new Date();
  }

  if (newStatus === SUBSCRIPTION_STATUS.PAUSED && !subscription.pausedAt) {
    updateData.pausedAt = new Date();
  }

  // ── Fetch and save usage line item ID when subscription becomes active ─────
  // Required for appUsageRecordCreate — cannot get this from webhook payload.
  // Must query currentAppInstallation.activeSubscriptions.lineItems via Admin API.
  if (
    newStatus === SUBSCRIPTION_STATUS.ACTIVE &&
    subscription.plan?.usageCapped &&
    !subscription.metadata?.usageLineItemId &&
    admin
  ) {
    const usageLineItemId = await fetchUsageLineItemId(admin, shopifySubscriptionId);
    if (usageLineItemId) {
      updateData.metadata = {
        ...(subscription.metadata ?? {}),
        usageLineItemId,
      };
      if (process.env.NODE_ENV !== "production") {
        console.log("[billing webhook] Saved usageLineItemId:", usageLineItemId);
      }
    } else {
      console.warn("[billing webhook] Could not fetch usageLineItemId for:", shopifySubscriptionId);
    }
  }

  await updateSubscription(subscription.id, updateData);

  // ── Cap update confirmation ────────────────────────────────────────────────
  // If the merchant just approved a cap change we requested from the admin
  // dashboard (services/capUpdate.server.js), this webhook's capped_amount
  // reflects the new value — write it to this subscription's own
  // effectiveUsageCap (per-subscription, safe — does NOT touch the shared
  // BillingPlan.usageCap, so other merchants on the same plan are unaffected)
  // and clear the pending state + its notice banner.
  if (
    sub.capped_amount != null &&
    subscription.pendingCapAmount != null &&
    toCents(parseFloat(sub.capped_amount)) === subscription.pendingCapAmount
  ) {
    await updateSubscription(subscription.id, {
      effectiveUsageCap: subscription.pendingCapAmount,
      pendingCapAmount: null,
      pendingCapUpdatedAt: null,
    });
    const pendingNotice = (subscription.metadata?.notices ?? []).find(
      (n) => n.type === "CAP_PENDING_APPROVAL"
    );
    if (pendingNotice) {
      await dismissSubscriptionNotice(subscription.id, pendingNotice.id);
    }
    await writeAuditLog({
      shop,
      event: BILLING_EVENTS.SUBSCRIPTION_UPDATED,
      payload: { action: "CAP_UPDATE_CONFIRMED", shopifySubscriptionId, newCappedAmount: sub.capped_amount },
      subscriptionId: subscription.id,
      source: "webhook",
    });
  }

  // ── Grace period side effects ─────────────────────────────────────────────
  if (
    newStatus === SUBSCRIPTION_STATUS.FROZEN &&
    previousStatus !== SUBSCRIPTION_STATUS.FROZEN
  ) {
    await startGracePeriod({
      subscriptionId: subscription.id,
      shop,
      shopifySubscriptionId,
    });
  }

  if (
    previousStatus === SUBSCRIPTION_STATUS.FROZEN &&
    newStatus === SUBSCRIPTION_STATUS.ACTIVE
  ) {
    await endGracePeriod({ subscriptionId: subscription.id, shop });
  }

  // ── Audit log ─────────────────────────────────────────────────────────────
  const statusEventMap = {
    [SUBSCRIPTION_STATUS.ACTIVE]:
      previousStatus === SUBSCRIPTION_STATUS.PENDING
        ? BILLING_EVENTS.SUBSCRIPTION_ACTIVATED
        : BILLING_EVENTS.SUBSCRIPTION_UPDATED,
    [SUBSCRIPTION_STATUS.CANCELLED]: BILLING_EVENTS.SUBSCRIPTION_CANCELLED,
    [SUBSCRIPTION_STATUS.PAUSED]: BILLING_EVENTS.SUBSCRIPTION_PAUSED,
    [SUBSCRIPTION_STATUS.FROZEN]: BILLING_EVENTS.SUBSCRIPTION_UPDATED,
    [SUBSCRIPTION_STATUS.EXPIRED]: BILLING_EVENTS.SUBSCRIPTION_UPDATED,
  };

  await writeAuditLog({
    shop,
    event: statusEventMap[newStatus] ?? BILLING_EVENTS.SUBSCRIPTION_UPDATED,
    payload: {
      shopifySubscriptionId,
      previousStatus,
      newStatus,
      planName: sub.name,
      price: sub.price,
    },
    subscriptionId: subscription.id,
    source: "webhook",
  });
}
