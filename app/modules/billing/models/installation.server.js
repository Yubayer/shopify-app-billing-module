import db from "../db.server.js";

/**
 * Record app installation. Safe to call on re-install (upsert).
 * @param {string} shop
 */
export async function recordInstall(shop) {
  return db.billingInstallation.upsert({
    where: { shop },
    update: { isActive: true, uninstalledAt: null },
    create: { shop, isActive: true },
  });
}

/**
 * Record app uninstallation.
 * @param {string} shop
 */
export async function recordUninstall(shop) {
  return db.billingInstallation.upsert({
    where: { shop },
    update: { isActive: false, uninstalledAt: new Date() },
    create: { shop, isActive: false, uninstalledAt: new Date() },
  });
}

/**
 * Check if shop currently has the app installed.
 * @param {string} shop
 * @returns {Promise<boolean>}
 */
export async function isInstalled(shop) {
  const record = await db.billingInstallation.findUnique({ where: { shop } });
  return record?.isActive ?? false;
}

/**
 * Count active installations.
 * @returns {Promise<number>}
 */
export async function countActiveInstallations() {
  return db.billingInstallation.count({ where: { isActive: true } });
}
