import { authenticate } from "../shopify.server.js";
import { handleOneTimePurchaseUpdate } from "../modules/billing/index.server.js";

export async function action({ request }) {
  const { topic, shop, payload, webhookId } = await authenticate.webhook(request);

  if (process.env.NODE_ENV !== "production") {
    console.log("Received APP_PURCHASES_ONE_TIME_UPDATE webhook for", shop);
  }

  if (topic !== "APP_PURCHASES_ONE_TIME_UPDATE") {
    return new Response(null, { status: 200 });
  }

  try {
    await handleOneTimePurchaseUpdate({ shop, payload, webhookId });
  } catch (err) {
    console.error("[billing webhook] purchases/one-time-update error:", err.message);
  }

  return new Response(null, { status: 200 });
}
