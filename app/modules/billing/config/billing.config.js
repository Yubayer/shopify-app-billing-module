import { BILLING_INTERVAL } from "../constants/billing.constants.js";

/**
 * ─── Billing Plan Types ───────────────────────────────────────────────────────
 */
export const PLAN_TYPE = /** @type {const} */ ({
  FREE:      "free",
  RECURRING: "recurring",
  ONE_TIME:  "one_time",
  USAGE:     "usage",
  HYBRID:    "hybrid",
});

/**
 * ─── Feature Keys ─────────────────────────────────────────────────────────────
 * Single source of truth for all feature identifiers.
 * Use these constants everywhere — never raw strings.
 */
export const FEATURES = /** @type {const} */ ({
  BASIC_ANALYTICS:    "basic_analytics",
  ADVANCED_ANALYTICS: "advanced_analytics",
  API_ACCESS:         "api_access",
  PRIORITY_SUPPORT:   "priority_support",
  USAGE_BILLING:      "usage_billing",
  ALL_UPDATES:        "all_updates",
});

/**
 * ─── Plan → Feature mapping ───────────────────────────────────────────────────
 * Defines which features each plan unlocks.
 * One-time (lifetime) buyers get ALL features automatically in hasFeatureAccess.
 */
export const PLAN_FEATURES = /** @type {Record<string, string[]>} */ ({
  free: [
    FEATURES.BASIC_ANALYTICS,
  ],
  pro: [
    FEATURES.BASIC_ANALYTICS,
    FEATURES.ADVANCED_ANALYTICS,
    FEATURES.API_ACCESS,
    FEATURES.PRIORITY_SUPPORT,
  ],
  "pro-annual": [
    FEATURES.BASIC_ANALYTICS,
    FEATURES.ADVANCED_ANALYTICS,
    FEATURES.API_ACCESS,
    FEATURES.PRIORITY_SUPPORT,
  ],
  lifetime: [
    FEATURES.BASIC_ANALYTICS,
    FEATURES.ADVANCED_ANALYTICS,
    FEATURES.API_ACCESS,
    FEATURES.PRIORITY_SUPPORT,
    FEATURES.ALL_UPDATES,
  ],
  usage: [
    FEATURES.BASIC_ANALYTICS,
    FEATURES.ADVANCED_ANALYTICS,
    FEATURES.USAGE_BILLING,
  ],
  hybrid: [
    FEATURES.BASIC_ANALYTICS,
    FEATURES.ADVANCED_ANALYTICS,
    FEATURES.API_ACCESS,
    FEATURES.PRIORITY_SUPPORT,
    FEATURES.USAGE_BILLING,
  ],
});

/** @type {PlanDefinition[]} */
export const PLANS = [
  // ── FREE ──────────────────────────────────────────────────────────────────
  {
    id: "free",
    name: "Free",
    type: PLAN_TYPE.FREE,
    interval: BILLING_INTERVAL.EVERY_30_DAYS,
    price: 0,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Get started at no cost.",
    billingNote: "Free forever",
    features: [
      { key: FEATURES.BASIC_ANALYTICS,    label: "Up to 100 orders/month",  included: true  },
      { key: FEATURES.BASIC_ANALYTICS,    label: "Basic analytics",          included: true  },
      { key: "email_support",             label: "Email support",            included: true  },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics",       included: false },
      { key: FEATURES.API_ACCESS,         label: "API access",               included: false },
    ],
  },

  // ── RECURRING — MONTHLY ───────────────────────────────────────────────────
  {
    id: "pro",
    name: "Pro",
    type: PLAN_TYPE.RECURRING,
    interval: BILLING_INTERVAL.EVERY_30_DAYS,
    price: 2900,
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: true,
    description: "Fixed monthly plan for growing stores.",
    billingNote: "Billed monthly · 14-day free trial",
    features: [
      { key: "unlimited_orders",          label: "Unlimited orders",         included: true  },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics",       included: true  },
      { key: FEATURES.PRIORITY_SUPPORT,   label: "Priority support",         included: true  },
      { key: FEATURES.API_ACCESS,         label: "API access",               included: true  },
      { key: FEATURES.USAGE_BILLING,      label: "Usage-based charges",      included: false },
    ],
  },

  // ── RECURRING — ANNUAL ────────────────────────────────────────────────────
  {
    id: "pro-annual",
    name: "Pro Annual",
    type: PLAN_TYPE.RECURRING,
    interval: BILLING_INTERVAL.ANNUAL,
    price: 27900,
    trialDays: 14,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Same as Pro but billed annually — save 20%.",
    billingNote: "Billed annually · Save 20% · 14-day free trial",
    features: [
      { key: "unlimited_orders",          label: "Unlimited orders",         included: true },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics",       included: true },
      { key: FEATURES.PRIORITY_SUPPORT,   label: "Priority support",         included: true },
      { key: FEATURES.API_ACCESS,         label: "API access",               included: true },
      { key: "annual_savings",            label: "20% discount vs monthly",  included: true },
    ],
  },

  // ── ONE-TIME ──────────────────────────────────────────────────────────────
  {
    id: "lifetime",
    name: "Lifetime",
    type: PLAN_TYPE.ONE_TIME,
    interval: BILLING_INTERVAL.EVERY_30_DAYS,
    price: 4900,
    trialDays: 0,
    usageCapped: false,
    usageCap: null,
    usageTerms: null,
    recommended: false,
    description: "Pay once, use forever. No recurring charges.",
    billingNote: "One-time payment · No subscription",
    features: [
      { key: "unlimited_orders",          label: "Unlimited orders",         included: true },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics",       included: true },
      { key: FEATURES.PRIORITY_SUPPORT,   label: "Priority support",         included: true },
      { key: FEATURES.API_ACCESS,         label: "API access",               included: true },
      { key: FEATURES.ALL_UPDATES,        label: "All future updates",       included: true },
    ],
  },

  // ── USAGE-BASED ───────────────────────────────────────────────────────────
  {
    id: "usage",
    name: "Pay as you go",
    type: PLAN_TYPE.USAGE,
    interval: BILLING_INTERVAL.EVERY_30_DAYS,
    price: 0,
    trialDays: 0,
    usageCapped: true,
    usageCap: 20000,
    usageTerms: "$0.01 per order processed · Capped at $200/month",
    recommended: false,
    description: "Only pay for what you use. Capped at $200/month.",
    billingNote: "Metered billing · $200/month cap",
    features: [
      { key: "per_order",                 label: "$0.01 per order",          included: true },
      { key: "no_minimum",                label: "No minimum charge",        included: true },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics",       included: true },
      { key: "email_support",             label: "Email support",            included: true },
      { key: FEATURES.PRIORITY_SUPPORT,   label: "Priority support",         included: false },
    ],
  },

  // ── HYBRID ────────────────────────────────────────────────────────────────
  {
    id: "hybrid",
    name: "Scale",
    type: PLAN_TYPE.HYBRID,
    interval: BILLING_INTERVAL.EVERY_30_DAYS,
    price: 1900,
    trialDays: 7,
    usageCapped: true,
    usageCap: 50000,
    usageTerms: "$0.005 per order above 1,000 · Capped at $500/month",
    recommended: false,
    description: "Low base fee + metered usage for high-volume stores.",
    billingNote: "$19/month base + metered usage · 7-day trial",
    features: [
      { key: "included_orders",           label: "First 1,000 orders included",       included: true },
      { key: "per_extra_order",           label: "$0.005 per additional order",        included: true },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics",                included: true },
      { key: FEATURES.PRIORITY_SUPPORT,   label: "Priority support",                  included: true },
      { key: "usage_cap",                 label: "$500/month usage cap",              included: true },
    ],
  },
];

// ─── Env helpers ──────────────────────────────────────────────────────────────
function envBool(key, fallback = false) {
  const val = process.env[key];
  if (val === undefined || val === "") return fallback;
  return val.toLowerCase() === "true";
}
function envInt(key, fallback) {
  const val = parseInt(process.env[key] ?? "", 10);
  return isNaN(val) ? fallback : val;
}
function envStr(key, fallback = "") {
  return process.env[key] ?? fallback;
}

// ─── Billing Config ───────────────────────────────────────────────────────────
export const BILLING_CONFIG = {
  get testMode() {
    const envVal = process.env.BILLING_TEST_MODE;
    if (envVal !== undefined && envVal !== "") return envVal.toLowerCase() === "true";
    return process.env.NODE_ENV !== "production";
  },
  get gracePeriodDays() { return envInt("BILLING_GRACE_PERIOD_DAYS", 3); },
  get allowFreePlan()   { return envBool("BILLING_ALLOW_FREE_PLAN", true); },
  get freePlanId()      { return envStr("BILLING_FREE_PLAN_ID", "free"); },
  plans: PLANS,
};

export function isFreePlan(plan) {
  return plan.type === PLAN_TYPE.FREE || (plan.price === 0 && !plan.usageCapped);
}
export function isOneTimePlan(plan) {
  return plan.type === PLAN_TYPE.ONE_TIME;
}
export function getPlanConfig(id) {
  return PLANS.find((p) => p.id === id);
}
export function getDisplayPlans() {
  return [...PLANS].sort((a, b) => a.price - b.price);
}
