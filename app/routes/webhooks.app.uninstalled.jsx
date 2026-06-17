import { authenticate } from "../shopify.server";
import db from "../db.server";
import { handleAppUninstalled } from "../modules/billing/index.server.js";

export const action = async ({ request }) => {
  const { shop, session, topic, webhookId } = await authenticate.webhook(request);

  if (process.env.NODE_ENV !== "production") {
    console.log(`Received ${topic} webhook for ${shop}`);
  }

  // Delete sessions for this shop
  if (session) {
    await db.session.deleteMany({ where: { shop } });
  }

  // Billing cleanup: cancel subscription + record uninstall
  try {
    await handleAppUninstalled({ shop, payload: {}, webhookId });
  } catch (err) {
    console.error("[billing] handleAppUninstalled error:", err.message);
  }

  return new Response();
};
