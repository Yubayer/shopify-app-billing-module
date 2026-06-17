import db from "../../../db.server.js";
import { GDPR_REQUEST_TYPE } from "../../../constants/billing.constants.js";

/**
 * Handle SHOP_REDACT GDPR webhook.
 * Delete all data for a shop after it has been uninstalled for 48 hours.
 *
 * @param {{ shop: string, payload: object }} params
 */
export async function handleShopRedact({ shop, payload }) {
  await db.billingGdprRequest.create({
    data: {
      shop,
      type: GDPR_REQUEST_TYPE.SHOP_REDACT,
      payload,
      status: "PENDING",
    },
  });

  // IMPORTANT: Shopify only sends this 48 hours after uninstall.
  // Delete all shop data here — in a transaction for safety.
  //
  // await db.$transaction([
  //   db.billingSubscription.deleteMany({ where: { shop } }),
  //   db.billingOneTimeCharge.deleteMany({ where: { shop } }),
  //   db.billingAuditLog.deleteMany({ where: { shop } }),
  //   db.billingInstallation.deleteMany({ where: { shop } }),
  //   db.billingWebhookLog.deleteMany({ where: { shop } }),
  //   db.billingCouponRedemption.deleteMany({ where: { shop } }),
  // ]);
  //
  // Mark PROCESSED after deletion.
}
