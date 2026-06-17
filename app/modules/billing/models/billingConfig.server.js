/**
 * ─── BillingConfig Model ──────────────────────────────────────────────────────
 * shop = null  → global default
 * shop = "xyz.myshopify.com" → per-shop override
 *
 * NOTE: Prisma does not support null in compound unique @@unique([key, shop])
 * when shop is null. Use findFirst with explicit null filter instead.
 */
import db from "../db.server.js";
import { CONFIG_DEFAULTS } from "../config/billingConfigDefaults.js";

/**
 * Get a config value — per-shop override → global → hardcoded default.
 */
export async function getConfig(key, shop = null) {
  // Per-shop override
  if (shop) {
    const override = await db.billingConfig.findFirst({
      where: { key, shop },
    });
    if (override !== null && override !== undefined) return override.value;
  }

  // Global (shop IS null)
  const global = await db.billingConfig.findFirst({
    where: { key, shop: null },
  });
  if (global !== null && global !== undefined) return global.value;

  // Hardcoded fallback
  return CONFIG_DEFAULTS[key] ?? null;
}

/**
 * Set a config value (upsert).
 * Uses findFirst + update/create instead of upsert to avoid null compound key issue.
 */
export async function setConfig(key, value, shop = null) {
  const existing = await db.billingConfig.findFirst({
    where: { key, shop },
  });

  if (existing) {
    return db.billingConfig.update({
      where: { id: existing.id },
      data:  { value },
    });
  }

  return db.billingConfig.create({
    data: { key, value, shop },
  });
}

/**
 * Delete a config entry.
 */
export async function deleteConfig(key, shop = null) {
  return db.billingConfig.deleteMany({
    where: { key, shop },
  });
}

/**
 * List all config entries, optionally filtered by shop.
 */
export async function listConfigs(shop = undefined) {
  return db.billingConfig.findMany({
    where:   shop !== undefined ? { shop } : undefined,
    orderBy: [{ shop: "asc" }, { key: "asc" }],
  });
}

/**
 * Get all global configs as a flat object with defaults filled in.
 */
export async function getAllGlobalConfigs() {
  const rows   = await db.billingConfig.findMany({ where: { shop: null } });
  const fromDb = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return { ...CONFIG_DEFAULTS, ...fromDb };
}

export { CONFIG_DEFAULTS };
