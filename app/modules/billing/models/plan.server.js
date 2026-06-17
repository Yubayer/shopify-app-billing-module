import db from "../db.server.js";
import { PlanNotFoundError } from "../errors/billing.errors.js";

/**
 * Get all active plans ordered by sortOrder ascending.
 * @returns {Promise<import("@prisma/client").BillingPlan[]>}
 */
export async function getActivePlans() {
  const now = new Date();
  return db.billingPlan.findMany({
    where: { isActive: true },
    include: {
      discounts: {
        where: {
          isActive: true,
          OR: [{ startsAt: null }, { startsAt: { lte: now } }],
          AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: { sortOrder: "asc" },
  });
}

/**
 * Get a single plan by id.
 * @param {string} id
 * @throws {PlanNotFoundError}
 */
export async function getPlanById(id) {
  const plan = await db.billingPlan.findUnique({ where: { id } });
  if (!plan) throw new PlanNotFoundError(id);
  return plan;
}

/**
 * Upsert a plan from config — used during app setup / seeding.
 * @param {{
 *   id: string, name: string, interval: string, price: number,
 *   currency?: string, trialDays?: number, usageCapped?: boolean,
 *   usageCap?: number|null, isActive?: boolean, sortOrder?: number,
 *   metadata?: object
 * }} data
 */
export async function upsertPlan(data) {
  return db.billingPlan.upsert({
    where: { id: data.id },
    update: { ...data, updatedAt: new Date() },
    create: data,
  });
}

/**
 * Deactivate a plan — existing subscribers keep theirs, new merchants won't see it.
 * @param {string} id
 */
export async function deactivatePlan(id) {
  return db.billingPlan.update({
    where: { id },
    data: { isActive: false },
  });
}
