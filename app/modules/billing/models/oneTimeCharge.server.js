import db from "../db.server.js";

/**
 * Create a one-time charge record (PENDING).
 * @param {{
 *   sessionId: string, shop: string, subscriptionId?: string,
 *   name: string, price: number, currency?: string,
 *   returnUrl: string, test?: boolean, idempotencyKey: string,
 *   shopifyChargeId?: string
 * }} data
 */
export async function createOneTimeCharge(data) {
  return db.billingOneTimeCharge.create({
    data: {
      ...data,
      status: "PENDING",
      currency: data.currency ?? "USD",
      test: data.test ?? false,
    },
  });
}

/**
 * Update a one-time charge status.
 * @param {string} id
 * @param {"PENDING"|"ACCEPTED"|"DECLINED"|"EXPIRED"} status
 * @param {{ shopifyChargeId?: string }} [extra]
 */
export async function updateOneTimeChargeStatus(id, status, extra = {}) {
  return db.billingOneTimeCharge.update({
    where: { id },
    data: { status, ...extra, updatedAt: new Date() },
  });
}

/**
 * Find a one-time charge by Shopify charge id.
 * @param {string} shopifyChargeId
 */
export async function getOneTimeChargeByShopifyId(shopifyChargeId) {
  return db.billingOneTimeCharge.findUnique({ where: { shopifyChargeId } });
}

/**
 * List all one-time charges for a shop.
 * @param {string} shop
 */
export async function listOneTimeCharges(shop) {
  return db.billingOneTimeCharge.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
  });
}
