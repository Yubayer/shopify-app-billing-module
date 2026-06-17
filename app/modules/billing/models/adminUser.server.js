/**
 * ─── Admin User Model ─────────────────────────────────────────────────────────
 * Shop domain based — no email/password.
 */
import db from "../db.server.js";

export async function listAdminUsers() {
  return db.billingAdminUser.findMany({
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
}

export async function getAdminUserByShop(shopDomain) {
  return db.billingAdminUser.findUnique({ where: { shopDomain } });
}

export async function createAdminUser(shopDomain) {
  return db.billingAdminUser.upsert({
    where: { shopDomain },
    update: { isActive: true },
    create: { shopDomain, isActive: true, isDefault: false },
  });
}

export async function deactivateAdminUser(shopDomain) {
  return db.billingAdminUser.update({
    where: { shopDomain },
    data: { isActive: false },
  });
}

export async function reactivateAdminUser(shopDomain) {
  return db.billingAdminUser.update({
    where: { shopDomain },
    data: { isActive: true },
  });
}

/**
 * Add multiple shops at once from a comma-separated string.
 * e.g. "shop1.myshopify.com, shop2.myshopify.com"
 */
export async function createAdminUsersFromList(commaSeparated) {
  const shops = commaSeparated
    .split(",")
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);

  const results = [];
  for (const shopDomain of shops) {
    const user = await db.billingAdminUser.upsert({
      where: { shopDomain },
      update: { isActive: true },
      create: { shopDomain, isActive: true, isDefault: false },
    });
    results.push(user);
  }
  return results;
}

export async function deleteAdminUser(shopDomain) {
  return db.billingAdminUser.delete({ where: { shopDomain } });
}