import { deduplicateWebhook } from "../../utils/webhook.dedup.server.js";
import {
  getOneTimeChargeByShopifyId,
  updateOneTimeChargeStatus,
} from "../../models/oneTimeCharge.server.js";
import { writeAuditLog } from "../../models/audit.server.js";
import {
  BILLING_EVENTS,
  ONE_TIME_CHARGE_STATUS,
} from "../../constants/billing.constants.js";
import { DuplicateWebhookError } from "../../errors/billing.errors.js";

/**
 * Handle APP_PURCHASES_ONE_TIME_UPDATE webhook.
 *
 * Confirmed Shopify payload structure:
 * {
 *   app_purchase_one_time: {
 *     admin_graphql_api_id: "gid://shopify/AppPurchaseOneTime/123",
 *     name: "Lifetime Plan",
 *     status: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED",
 *     admin_graphql_api_shop_id: "gid://shopify/Shop/...",
 *     created_at: "...",
 *     updated_at: "...",
 *   }
 * }
 *
 * This is a SAFETY NET for the return-URL polling flow in routes/return.jsx.
 * That flow already syncs status when the merchant clicks back through to the
 * app — but if they close the tab or the redirect drops, the charge record
 * could stay PENDING forever. This webhook catches that case independently.
 *
 * @param {{ shop: string, payload: object, webhookId: string }} params
 */
export async function handleOneTimePurchaseUpdate({ shop, payload, webhookId }) {
  // Deduplicate
  try {
    await deduplicateWebhook({
      shopifyId: webhookId,
      topic: "app_purchases_one_time/update",
      shop,
    });
  } catch (err) {
    if (err instanceof DuplicateWebhookError) return;
    throw err;
  }

  const charge = payload.app_purchase_one_time;
  if (!charge) {
    console.error("[billing webhook] Missing app_purchase_one_time in payload");
    return;
  }

  const shopifyChargeId = charge.admin_graphql_api_id;
  if (!shopifyChargeId) {
    console.error("[billing webhook] Missing admin_graphql_api_id in one-time charge payload");
    return;
  }

  const record = await getOneTimeChargeByShopifyId(shopifyChargeId);
  if (!record) {
    // Race condition — webhook beat the createCharge() response, that's fine.
    console.warn("[billing webhook] One-time charge not in DB yet:", shopifyChargeId);
    return;
  }

  const newStatus = charge.status?.toUpperCase();
  if (!newStatus || record.status === newStatus) return; // no change, or already synced

  await updateOneTimeChargeStatus(record.id, newStatus);

  const eventMap = {
    [ONE_TIME_CHARGE_STATUS.ACCEPTED]: BILLING_EVENTS.ONE_TIME_CHARGE_ACCEPTED,
    [ONE_TIME_CHARGE_STATUS.DECLINED]: BILLING_EVENTS.ONE_TIME_CHARGE_DECLINED,
    [ONE_TIME_CHARGE_STATUS.EXPIRED]: BILLING_EVENTS.ONE_TIME_CHARGE_EXPIRED,
  };

  await writeAuditLog({
    shop,
    event: eventMap[newStatus] ?? BILLING_EVENTS.WEBHOOK_RECEIVED,
    payload: {
      shopifyChargeId,
      previousStatus: record.status,
      newStatus,
      name: charge.name,
    },
    sessionId: record.sessionId,
    source: "webhook",
  });
}
