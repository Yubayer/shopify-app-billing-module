/**
 * ─── Seed: Hybrid Plans ───────────────────────────────────────────────────────
 *
 * Populates BillingPlan table with HYBRID type plans.
 * Hybrid = fixed recurring base fee + metered usage on top.
 * Shopify uses BOTH AppRecurringPricingDetails and AppUsagePricingDetails
 * as line items in the same AppSubscriptionCreate mutation.
 *
 * Run:
 *   npx prisma db seed -- --seed hybrid
 *   OR directly:
 *   node prisma/seeds/seed.hybrid.js
 *
 * Important notes:
 *  - price: the recurring base fee in USD cents
 *  - usageCap: the metered usage cap in USD cents (on top of the base fee)
 *  - usageTerms: shown to merchant at approval — must describe what triggers charges
 *  - Shopify requires usageTerms to be present to create a usage line item
 *  - Usage line item ID is fetched after activation via
 *    currentAppInstallation.activeSubscriptions.lineItems
 *    and stored in subscription.metadata.usageLineItemId
 *  - Hybrid plans ONLY support EVERY_30_DAYS interval —
 *    Shopify does NOT allow usage line items with ANNUAL interval
 *    (https://shopify.dev/docs/api/admin-graphql/latest/mutations/appSubscriptionCreate)
 *  - Discounts via coupon apply to the base fee only, not the usage cap
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** @type {import("../../app/modules/billing/config/billing.config.js").PlanDefinition[]} */
const HYBRID_PLANS = [
  // ── STARTER HYBRID — Low base + small usage cap ───────────────────────────
  {
    id: "hybrid-starter",
    name: "Starter Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 990, // $9.90/month base
    trialDays: 7,
    usageCapped: true,
    usageCap: 10000, // $100.00/month usage cap
    usageTerms:
      "$0.02 per order above 100 in a billing period · Capped at $100/month additional charges",
    recommended: false,
    description:
      "A low monthly base fee that covers your first 100 orders, plus small usage charges for high-traffic months. First 100 orders are always included in the base fee.",
    billingNote: "$9.90/month base · First 100 orders included · $0.02/order after · 7-day trial",
    features: [
      { label: "First 100 orders/month included", included: true },
      { label: "$0.02/order above 100", included: true },
      { label: "Usage cap at $100/month extra", included: true },
      { label: "Basic analytics dashboard", included: true },
      { label: "Email support (24h response)", included: true },
      { label: "3 staff accounts", included: true },
      { label: "CSV export", included: true },
      { label: "Advanced analytics", included: false },
      { label: "API access", included: false },
    ],
  },

  // ── GROWTH HYBRID — Mid base + moderate usage cap (most popular) ──────────
  {
    id: "hybrid-growth",
    name: "Growth Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 1900, // $19.00/month base
    trialDays: 7,
    usageCapped: true,
    usageCap: 30000, // $300.00/month usage cap
    usageTerms:
      "$0.01 per order above 500 in a billing period · Capped at $300/month additional charges",
    recommended: true,
    description:
      "Best for growing stores with variable order volumes. $19/month covers your first 500 orders, then only $0.01 per additional order. Total usage charges never exceed $300/month.",
    billingNote: "$19/month base · First 500 orders included · $0.01/order after · 7-day trial",
    features: [
      { label: "First 500 orders/month included", included: true },
      { label: "$0.01/order above 500 (lowest rate)", included: true },
      { label: "Usage cap at $300/month extra", included: true },
      { label: "Advanced analytics + reports", included: true },
      { label: "Priority support (12h response)", included: true },
      { label: "5 staff accounts", included: true },
      { label: "CSV + JSON export", included: true },
      { label: "Webhook integrations", included: true },
      { label: "API access", included: false },
    ],
  },

  // ── PRO HYBRID — Strong base + large usage cap ────────────────────────────
  {
    id: "hybrid-pro",
    name: "Scale Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 4900, // $49.00/month base
    trialDays: 14,
    usageCapped: true,
    usageCap: 50000, // $500.00/month usage cap
    usageTerms:
      "$0.005 per order above 2,000 in a billing period · Capped at $500/month additional charges",
    recommended: false,
    description:
      "For established stores with high and variable order volumes. Base fee covers up to 2,000 orders/month. Extra usage at just $0.005/order — the most cost-efficient rate for stores that occasionally spike.",
    billingNote: "$49/month base · First 2,000 orders included · $0.005/order after · 14-day trial",
    features: [
      { label: "First 2,000 orders/month included", included: true },
      { label: "$0.005/order above 2,000", included: true },
      { label: "Usage cap at $500/month extra", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Priority support (4h response)", included: true },
      { label: "10 staff accounts", included: true },
      { label: "API access (10k req/day)", included: true },
      { label: "Webhook integrations", included: true },
    ],
  },

  // ── ENTERPRISE HYBRID — Premium base + very large usage cap ──────────────
  {
    id: "hybrid-enterprise",
    name: "Enterprise Plus",
    type: "hybrid",
    interval: "EVERY_30_DAYS",
    price: 19900, // $199.00/month base
    trialDays: 14,
    usageCapped: true,
    usageCap: 200000, // $2,000.00/month usage cap
    usageTerms:
      "$0.001 per API call or order above 20,000 in a billing period · Capped at $2,000/month additional charges",
    recommended: false,
    description:
      "Enterprise-grade plan for the largest Shopify stores. $199/month covers up to 20,000 orders. Ultra-low $0.001/call or order rate above that. Dedicated support and SLA included. Maximum usage charges capped at $2,000/month.",
    billingNote: "$199/month base · 20,000 orders included · $0.001/call after · 14-day trial",
    features: [
      { label: "First 20,000 orders/month included", included: true },
      { label: "$0.001/call or order above 20,000", included: true },
      { label: "Usage cap at $2,000/month extra", included: true },
      { label: "Advanced analytics + custom reports", included: true },
      { label: "Dedicated account manager", included: true },
      { label: "Unlimited staff accounts", included: true },
      { label: "API access (500k req/day)", included: true },
      { label: "SLA guarantee (99.9% uptime)", included: true },
      { label: "White-label reports", included: true },
    ],
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatPrice(plan) {
  const base = `$${(plan.price / 100).toFixed(2)}/mo base`;
  const cap = plan.usageCap ? ` + usage (cap $${(plan.usageCap / 100).toFixed(0)}/mo)` : "";
  return `${base}${cap}`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("🌱  Seeding HYBRID plans...\n");
  console.log("  ℹ️   Note: Hybrid plans use EVERY_30_DAYS only.");
  console.log("       Shopify does not support usage line items with ANNUAL interval.\n");

  for (const [index, plan] of HYBRID_PLANS.entries()) {
    const data = {
      name: plan.name,
      interval: plan.interval,
      price: plan.price,
      currency: "USD",
      trialDays: plan.trialDays ?? 0,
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
      `  ✓  ⚡ Hybrid      [${plan.id.padEnd(18)}]  ${plan.name.padEnd(22)}  ${formatPrice(plan)}${plan.recommended ? "  ★ recommended" : ""}${plan.trialDays ? `  (${plan.trialDays}-day trial)` : ""}`
    );
  }

  // Deactivate stale hybrid plans
  const seedIds = HYBRID_PLANS.map((p) => p.id);
  const stale = await prisma.billingPlan.updateMany({
    where: {
      id: { notIn: seedIds },
      isActive: true,
      metadata: { path: ["type"], equals: "hybrid" },
    },
    data: { isActive: false },
  });
  if (stale.count > 0) {
    console.log(`\n  ⚠️   Deactivated ${stale.count} stale hybrid plan(s)`);
  }

  const total = await prisma.billingPlan.count({
    where: {
      isActive: true,
      metadata: { path: ["type"], equals: "hybrid" },
    },
  });
  console.log(`\n✅  Done — ${total} active hybrid plan(s) in database.\n`);
}

main()
  .catch((err) => {
    console.error("\n❌  Seed failed:\n", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
