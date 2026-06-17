import { authenticate } from "../shopify.server.js";
import { handleUsageApproachingCap } from "../modules/billing/index.server.js";

export async function action({ request }) {
  const { topic, shop, payload, webhookId } = await authenticate.webhook(request);

  if (process.env.NODE_ENV !== "production") {
    console.log("Received APP_SUBSCRIPTIONS_APPROACHING_CAPPED_AMOUNT webhook for", shop);
  }

  if (topic !== "APP_SUBSCRIPTIONS_APPROACHING_CAPPED_AMOUNT") {
    return new Response(null, { status: 200 });
  }

  try {
    await handleUsageApproachingCap({ shop, payload, webhookId });
  } catch (err) {
    console.error("[billing webhook] subscriptions/approaching-capped-amount error:", err.message);
  }

  return new Response(null, { status: 200 });
}
