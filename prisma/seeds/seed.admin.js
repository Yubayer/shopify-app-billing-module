/**
 * ─── Seed: Default Admin Shop ────────────────────────────────────────────────
 * Creates the default admin shop from env var.
 * Run once after deploy:
 *   node app/seeds/seed.admin.js
 *
 * Required env:
 *   BILLING_ADMIN_DEFAULT_SHOP=novaalab-app-test.myshopify.com
 *
 * Optional (add sub-admins at seed time):
 *   BILLING_ADMIN_SUB_SHOPS=shop1.myshopify.com,shop2.myshopify.com
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const defaultShop = process.env.BILLING_ADMIN_DEFAULT_SHOP;

  if (!defaultShop) {
    console.error("❌  Set BILLING_ADMIN_DEFAULT_SHOP env var first.");
    process.exit(1);
  }

  console.log(`\n🌱  Seeding billing admin users...\n`);

  // Default admin
  await prisma.billingAdminUser.upsert({
    where: { shopDomain: defaultShop },
    update: { isActive: true, isDefault: true },
    create: { shopDomain: defaultShop, isActive: true, isDefault: true },
  });
  console.log(`  ✓  Default admin : ${defaultShop}`);

  // Sub-admins from env
  const subShops = process.env.BILLING_ADMIN_SUB_SHOPS;
  if (subShops) {
    const shops = subShops.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    for (const shop of shops) {
      await prisma.billingAdminUser.upsert({
        where: { shopDomain: shop },
        update: { isActive: true },
        create: { shopDomain: shop, isActive: true, isDefault: false },
      });
      console.log(`  ✓  Sub-admin     : ${shop}`);
    }
  }

  const total = await prisma.billingAdminUser.count({ where: { isActive: true } });
  console.log(`\n✅  Done — ${total} active admin shop(s).\n`);
  console.log(`   → Access at: /billing-admin\n`);
}

main()
  .catch(err => { console.error("\n❌  Seed failed:\n", err); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });