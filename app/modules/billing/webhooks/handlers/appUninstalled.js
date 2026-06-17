import { deduplicateWebhook } from "../../utils/webhook.dedup.server.js";
import { handleUninstall } from "../../services/cancel.server.js";
import { DuplicateWebhookError } from "../../errors/billing.errors.js";

/**
 * Handle APP_UNINSTALLED webhook.
 * @param {{ shop: string, payload: object, webhookId: string }} params
 */
export async function handleAppUninstalled({ shop, payload, webhookId }) {
  try {
    await deduplicateWebhook({
      shopifyId: webhookId,
      topic: "app/uninstalled",
      shop,
    });
  } catch (err) {
    if (err instanceof DuplicateWebhookError) return;
    throw err;
  }

  await handleUninstall({ shop });
}
