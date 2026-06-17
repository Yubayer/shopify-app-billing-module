import db from "../../../db.server.js";
import { GDPR_REQUEST_TYPE } from "../../../constants/billing.constants.js";

/**
 * Handle CUSTOMERS_DATA_REQUEST GDPR webhook.
 * Shopify asks what data we hold for a customer.
 * Log it — in a real app you would also email a data export to the store owner.
 *
 * @param {{ shop: string, payload: object }} params
 */
export async function handleCustomerDataRequest({ shop, payload }) {
  await db.billingGdprRequest.create({
    data: {
      shop,
      type: GDPR_REQUEST_TYPE.CUSTOMER_DATA_REQUEST,
      payload,
      status: "PENDING",
    },
  });

  // TODO: implement data export and notify shop owner
  // Mark processed after export is sent
  // await db.billingGdprRequest.update({ where: { id }, data: { status: "PROCESSED" } });
}
