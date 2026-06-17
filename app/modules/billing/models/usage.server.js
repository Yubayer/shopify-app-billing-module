import db from "../db.server.js";

/**
 * Create a usage record after successful Shopify reporting.
 * @param {{
 *   subscriptionId: string, shopifyUsageId?: string,
 *   description: string, price: number, currency?: string,
 *   idempotencyKey: string
 * }} data
 */
export async function createUsageRecord(data) {
  return db.billingUsageRecord.create({
    data: {
      ...data,
      currency: data.currency ?? "USD",
    },
  });
}

/**
 * Get total usage amount (cents) in the current billing period for a subscription.
 * @param {string} subscriptionId
 * @param {Date} periodStart
 * @returns {Promise<number>} total cents used
 */
export async function getUsageTotal(subscriptionId, periodStart) {
  const result = await db.billingUsageRecord.aggregate({
    where: {
      subscriptionId,
      createdAt: { gte: periodStart },
    },
    _sum: { price: true },
  });
  return result._sum.price ?? 0;
}

/**
 * List usage records for a subscription, newest first.
 * @param {string} subscriptionId
 * @param {{ take?: number, skip?: number }} [pagination]
 */
export async function listUsageRecords(subscriptionId, pagination = {}) {
  return db.billingUsageRecord.findMany({
    where: { subscriptionId },
    orderBy: { createdAt: "desc" },
    ...pagination,
  });
}
