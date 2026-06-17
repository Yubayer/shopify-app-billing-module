import db from "../db.server.js";

/**
 * Get the currently active discount for a plan (if any).
 * @param {string} planId
 * @returns {Promise<import("@prisma/client").BillingDiscount | null>}
 */
export async function getActiveDiscount(planId) {
  const now = new Date();
  return db.billingDiscount.findFirst({
    where: {
      planId,
      isActive: true,
      OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Create a plan-level discount.
 * @param {{
 *   planId: string, type: "FOREVER"|"LIMITED",
 *   percentage: number, durationLimitInIntervals?: number|null,
 *   startsAt?: Date|null, expiresAt?: Date|null
 * }} data
 */
export async function createDiscount(data) {
  return db.billingDiscount.create({ data });
}

/**
 * Deactivate a discount.
 * @param {string} id
 */
export async function deactivateDiscount(id) {
  return db.billingDiscount.update({
    where: { id },
    data: { isActive: false, updatedAt: new Date() },
  });
}
