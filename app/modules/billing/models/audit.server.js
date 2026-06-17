import db from "../db.server.js";
import { AUDIT_SOURCE } from "../constants/billing.constants.js";

/**
 * Write an immutable audit log entry.
 * Never update or delete these records.
 *
 * @param {{
 *   shop: string,
 *   event: string,
 *   payload: object,
 *   sessionId?: string | null,
 *   subscriptionId?: string | null,
 *   source?: "app" | "webhook"
 * }} params
 */
export async function writeAuditLog({
  shop,
  event,
  payload,
  sessionId = null,
  subscriptionId = null,
  source = AUDIT_SOURCE.APP,
}) {
  return db.billingAuditLog.create({
    data: { shop, event, payload, sessionId, subscriptionId, source },
  });
}

/**
 * Query audit logs for a shop, newest first.
 * @param {string} shop
 * @param {{ event?: string, take?: number, skip?: number }} [filters]
 */
export async function getAuditLogs(shop, filters = {}) {
  const { event, take = 50, skip = 0 } = filters;
  return db.billingAuditLog.findMany({
    where: {
      shop,
      ...(event ? { event } : {}),
    },
    orderBy: { createdAt: "desc" },
    take,
    skip,
  });
}
