/**
 * ─── Seed: Usage-Based Plans ──────────────────────────────────────────────────
 *
 * Populates BillingPlan table with USAGE type plans.
 * Pure metered billing — no fixed base fee. Merchant pays only for what they use.
 * Shopify uses AppUsagePricingDetails line item for these.
 *
 * Run:
 *   npx prisma db seed -- --seed usage
 *   OR directly:
 *   node prisma/seeds/seed.usage.js
 *
 * Important notes:
 *  - price: 0 for all usage plans (no base fee)
 *  - usageCapped: true — Shopify requires a cap for all usage plans
 *  - usageCap is in USD cents (e.g. $200 cap → 20000)
 *  - usageTerms is shown to merchant at approval time — must be clear and accurate
 *  - After subscription activates, usageLineItemId is fetched via
 *    currentAppInstallation.activeSubscriptions.lineItems and saved to
 *    subscription.metadata.usageLineItemId — required for appUsageRecordCreate
 *  - reportUsage() in usage.service.server.js handles charge reporting
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** @type {import("../../app/modules/billing/config/billing.config.js").PlanDefinition[]} */
const USAGE_PLANS = [
  // ── MICRO — Pay as you go (very low volume) ───────────────────────────────
  {
    id: "usage-micro",
    name: "Micro",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 5000, // $50.00 cap/month
    usageTerms:
      "$0.05 per order processed · Billed monthly based on actual usage · Capped at $50/month",
    recommended: false,
    description:
      "Pay only for what you use — perfect for very small or seasonal stores. No monthly commitment. Charges start at $0.05 per order and never exceed $50/month.",
    billingNote: "$0.05/order · $50/month max cap · No minimum charge",
    features: [
      { label: "Pay per order ($0.05 each)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $50/month (Shopify enforced)", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (48h response)", included: true },
      { label: "1 staff account", included: true },
      { label: "Advanced analytics", included: false },
      { label: "Priority support", included: false },
      { label: "API access", included: false },
    ],
  },

  // ── GROWTH — Pay as you go (recommended for most) ─────────────────────────
  {
    id: "usage-growth",
    name: "Growth",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 20000, // $200.00 cap/month
    usageTerms:
      "$0.02 per order processed · Billed monthly based on actual usage · Capped at $200/month",
    recommended: true,
    description:
      "Grow without worrying about fixed monthly costs. Pay $0.02 per order — cheaper per order than Micro once you're processing more than 100 orders/month. Never pay more than $200/month.",
    billingNote: "$0.02/order · $200/month max cap · No minimum charge",
    features: [
      { label: "Pay per order ($0.02 each)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $200/month (Shopify enforced)", included: true },
      { label: "Advanced analytics dashboard", included: true },
      { label: "Priority email support (12h response)", included: true },
      { label: "5 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "API access", included: false },
    ],
  },

  // ── SCALE — Pay as you go (high volume) ──────────────────────────────────
  {
    id: "usage-scale",
    name: "Scale",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 50000, // $500.00 cap/month
    usageTerms:
      "$0.01 per order processed · Billed monthly based on actual usage · Capped at $500/month",
    recommended: false,
    description:
      "For high-volume stores that want full flexibility. At $0.01/order you get the lowest per-order rate on any usage plan. Ideal for stores processing 5,000+ orders/month.",
    billingNote: "$0.01/order · $500/month max cap · No minimum charge",
    features: [
      { label: "Pay per order ($0.01 each — lowest rate)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $500/month (Shopify enforced)", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "CSV + JSON export", included: true },
    ],
  },

  // ── ENTERPRISE — Pay as you go (API-heavy) ────────────────────────────────
  {
    id: "usage-enterprise",
    name: "Enterprise Usage",
    type: "usage",
    interval: "EVERY_30_DAYS",
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 200000, // $2000.00 cap/month
    usageTerms:
      "$0.005 per API call or order · Billed monthly based on actual usage · Capped at $2,000/month",
    recommended: false,
    description:
      "For enterprise-grade usage — high API throughput, unlimited scale, and a generous cap. Charges based on combined API calls and orders at $0.005 each.",
    billingNote: "$0.005/call or order · $2,000/month max cap · Dedicated support",
    features: [
      { label: "$0.005/call or order (lowest enterprise rate)", included: true },
      { label: "No monthly minimum charge", included: true },
      { label: "Cap at $2,000/month (Shopify enforced)", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (500k req/day)", included: true },
      { label: "SLA guarantee (99.9% uptime)", included: true },
    ],
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatPrice(plan) {
  const cap = plan.usageCap ? `$${(plan.usageCap / 100).toFixed(0)} cap` : "no cap";
  return `Metered (${cap}/mo)`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱  Seeding USAGE plans...\n");

  for (const [index, plan] of USAGE_PLANS.entries()) {
    const data = {
      name: plan.name,
      interval: plan.interval,
      price: 0, // always 0 for usage-only plans
      currency: "USD",
      trialDays: 0,
      usageCapped: true,
      usageCap: plan.usageCap,
      isActive: true,
      sortOrder: index,
      metadata: {
        type: plan.type,
        recommended: plan.recommended ?? false,
        description: plan.description ?? "",
        billingNote: plan.billingNote ?? "",
        usageTerms: plan.usageTerms,
        features: plan.features ?? [],
      },
    };

    await prisma.billingPlan.upsert({
      where: { id: plan.id },
      update: data,
      create: { id: plan.id, ...data },
    });

    console.log(
      `  ✓  📊 Usage       [${plan.id.padEnd(18)}]  ${plan.name.padEnd(22)}  ${formatPrice(plan)}${plan.recommended ? "  ★ recommended" : ""}`
    );
  }

  // Deactivate stale usage plans
  const seedIds = USAGE_PLANS.map((p) => p.id);
  const stale = await prisma.billingPlan.updateMany({
    where: {
      id: { notIn: seedIds },
      isActive: true,
      metadata: { path: ["type"], equals: "usage" },
    },
    data: { isActive: false },
  });
  if (stale.count > 0) {
    console.log(`\n  ⚠️   Deactivated ${stale.count} stale usage plan(s)`);
  }

  const total = await prisma.billingPlan.count({
    where: {
      isActive: true,
      metadata: { path: ["type"], equals: "usage" },
    },
  });
  console.log(`\n✅  Done — ${total} active usage plan(s) in database.\n`);
}

main()
  .catch((err) => {
    console.error("\n❌  Seed failed:\n", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
