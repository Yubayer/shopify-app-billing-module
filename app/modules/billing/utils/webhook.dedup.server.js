import db from "../db.server.js";
import { DuplicateWebhookError } from "../errors/billing.errors.js";

/**
 * ─── Webhook Deduplication ────────────────────────────────────────────────────
 * Shopify may deliver the same webhook more than once.
 * Call this at the top of every webhook handler before any processing.
 *
 * @param {{ shopifyId: string, topic: string, shop: string }} params
 * @throws {DuplicateWebhookError} if the webhook was already processed
 */
export async function deduplicateWebhook({ shopifyId, topic, shop }) {
  try {
    await db.billingWebhookLog.create({
      data: { shopifyId, topic, shop },
    });
  } catch (err) {
    // Prisma unique constraint violation → already processed
    if (err?.code === "P2002") {
      throw new DuplicateWebhookError(shopifyId);
    }
    throw err;
  }
}
