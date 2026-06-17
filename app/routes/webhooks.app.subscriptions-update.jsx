import { authenticate } from "../shopify.server.js";
import { handleSubscriptionUpdate } from "../modules/billing/index.server.js";

export async function action({ request }) {
  const { topic, shop, payload, webhookId, admin } = await authenticate.webhook(request);

  if (process.env.NODE_ENV !== "production") {
    console.log("Received APP_SUBSCRIPTIONS_UPDATE webhook for", shop);
  }

  if (topic !== "APP_SUBSCRIPTIONS_UPDATE") {
    return new Response(null, { status: 200 });
  }

  try {
    // Pass admin so the handler can fetch usageLineItemId from Shopify API
    await handleSubscriptionUpdate({ shop, payload, webhookId, admin });
  } catch (err) {
    console.error("[billing webhook] subscriptions/update error:", err.message);
  }

  return new Response(null, { status: 200 });
}
