import { deduplicateWebhook } from "../../utils/webhook.dedup.server.js";
import { getSubscriptionByShopifyId } from "../../models/subscription.server.js";
import { writeAuditLog } from "../../models/audit.server.js";
import { BILLING_EVENTS } from "../../constants/billing.constants.js";
import { DuplicateWebhookError } from "../../errors/billing.errors.js";

/**
 * Handle APP_SUBSCRIPTIONS_APPROACHING_CAPPED_AMOUNT webhook.
 *
 * Fires once when a usage (or hybrid) subscription's balance crosses 90% of
 * its capped amount for the current billing period. Use this to warn the
 * merchant before usage reporting starts failing (UsageCapExceededError).
 *
 * Confirmed Shopify payload structure:
 * {
 *   app_subscription: {
 *     admin_graphql_api_id: "gid://shopify/AppSubscription/123",
 *     name: "Growth",
 *     balance_used: 18.0,
 *     capped_amount: "20.0",
 *     currency_code: "USD",
 *     admin_graphql_api_shop_id: "gid://shopify/Shop/...",
 *     created_at: "...",
 *     updated_at: "...",
 *   }
 * }
 *
 * NOTE: this handler only writes an audit log entry — it does NOT send a
 * merchant-facing notification (email / Slack / in-app banner) out of the
 * box, since that depends on whichever notification system the host app
 * uses. Wire your own call at the marked hook point below.
 *
 * @param {{ shop: string, payload: object, webhookId: string }} params
 */
export async function handleUsageApproachingCap({ shop, payload, webhookId }) {
  // Deduplicate
  try {
    await deduplicateWebhook({
      shopifyId: webhookId,
      topic: "app_subscriptions/approaching_capped_amount",
      shop,
    });
  } catch (err) {
    if (err instanceof DuplicateWebhookError) return;
    throw err;
  }

  const sub = payload.app_subscription;
  if (!sub) {
    console.error("[billing webhook] Missing app_subscription in approaching-cap payload");
    return;
  }

  const shopifySubscriptionId = sub.admin_graphql_api_id;
  const subscription = shopifySubscriptionId
    ? await getSubscriptionByShopifyId(shopifySubscriptionId)
    : null;

  const balanceUsed = Number(sub.balance_used ?? 0);
  const cappedAmount = Number(sub.capped_amount ?? 0);
  const percentUsed = cappedAmount > 0 ? Math.round((balanceUsed / cappedAmount) * 100) : null;

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.USAGE_CAP_WARNING,
    payload: {
      shopifySubscriptionId,
      balanceUsed,
      cappedAmount,
      currencyCode: sub.currency_code,
      percentUsed,
    },
    subscriptionId: subscription?.id ?? null,
    source: "webhook",
  });

  // ── Hook point: notify the merchant ───────────────────────────────────────
  // Example: await sendUsageCapWarningEmail({ shop, percentUsed, cappedAmount });
  // Example: await postSlackAlert(`${shop} is at ${percentUsed}% of usage cap`);
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `[billing webhook] ${shop} reached ~${percentUsed}% of usage cap ` +
      `(${balanceUsed}/${cappedAmount} ${sub.currency_code})`
    );
  }
}
