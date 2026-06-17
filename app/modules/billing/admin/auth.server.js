/**
 * ─── Billing Admin Auth ───────────────────────────────────────────────────────
 * Fully Shopify flow — no email/password, no custom session.
 * Uses authenticate.admin(request) to get the current shop domain,
 * then checks if that shop is in the BillingAdminUser table.
 *
 * Default admin shop comes from env: BILLING_ADMIN_DEFAULT_SHOP
 * Sub-admins are added via the dashboard (comma-separated shop domains).
 *
 * Usage in loader:
 *   export async function loader({ request }) {
 *     const { session } = await requireBillingAdmin(request);
 *     // session.shop = verified admin shop domain
 *   }
 */

import { authenticate } from "../shopify.server.js";
import { redirect } from "react-router";
import db from "../db.server.js";

/**
 * Require that the current Shopify session belongs to an allowed admin shop.
 * If not → redirect to /app.
 *
 * @param {Request} request
 * @returns {Promise<{ admin: object, session: object, shop: string }>}
 */
export async function requireBillingAdmin(request) {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;

  const adminUser = await db.billingAdminUser.findUnique({
    where: { shopDomain: shop },
  });

  if (!adminUser || !adminUser.isActive) {
    throw redirect("/app");
  }

  // Update lastLoginAt
  await db.billingAdminUser.update({
    where: { shopDomain: shop },
    data:  { lastLoginAt: new Date() },
  });

  return { admin, session, shop, adminUser };
}

/**
 * Check if a shop is an allowed admin without throwing.
 * @param {string} shop
 * @returns {Promise<boolean>}
 */
export async function isAdminShop(shop) {
  const user = await db.billingAdminUser.findUnique({
    where: { shopDomain: shop },
  });
  return !!user?.isActive;
}
