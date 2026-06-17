import db from "../../../db.server.js";
import { GDPR_REQUEST_TYPE } from "../../../constants/billing.constants.js";

/**
 * Handle CUSTOMERS_REDACT GDPR webhook.
 * Delete or anonymize the specified customer's data.
 *
 * @param {{ shop: string, payload: object }} params
 */
export async function handleCustomerRedact({ shop, payload }) {
  await db.billingGdprRequest.create({
    data: {
      shop,
      type: GDPR_REQUEST_TYPE.CUSTOMER_REDACT,
      payload,
      status: "PENDING",
    },
  });

  // TODO: delete or anonymize the customer's personal data from your DB.
  // The payload contains customer.id and customer.email.
  // Billing module doesn't store customer PII by default — if you added any,
  // delete it here and mark the request PROCESSED.
}
