import { authenticate } from "../shopify.server.js";
import { handleCustomerDataRequest } from "../modules/billing/index.js";

export async function action({ request }) {
  const { shop, payload } = await authenticate.webhook(request);
  await handleCustomerDataRequest({ shop, payload });
  return new Response(null, { status: 200 });
}
