/**
 * ─── Billing Module — Route Paths ────────────────────────────────────────────
 * Single source of truth for every merchant-facing and admin-dashboard URL
 * used by this module. Update paths here ONLY — every route component,
 * service, and guard imports from this file instead of hardcoding literal
 * path strings, so a rename never goes silently out of sync again.
 *
 * These values MUST match the route() calls wired in app/routes.js exactly.
 * If you change a path here, update routes.js too (and vice versa).
 */

export const BILLING_ROUTES = {
  PRICING: "/app/plan-and-pricing",
  ACTIVE: "/app/plan-and-pricing/active",
  CANCEL: "/app/plan-and-pricing/cancel",
  RETURN: "/app/plan-and-pricing/return",
  oneTime: (planId) => `/app/plan-and-pricing/one-time/${planId}`,
  recurring: (planId) => `/app/plan-and-pricing/recurring/${planId}`,
  usage: (planId) => `/app/plan-and-pricing/usage/${planId}`,
  hybrid: (planId) => `/app/plan-and-pricing/hybrid/${planId}`,
};

export const DASHBOARD_ROUTES = {
  ROOT: "/billing-dashboard",
  DISCOUNTS: "/billing-dashboard/discounts",
  COUPONS: "/billing-dashboard/coupons",
  CONFIG: "/billing-dashboard/config",
  USER_ROLE: "/billing-dashboard/user-role",
  SHOP_LIST: "/billing-dashboard/shop-list",
  shopDetail: (shop) => `/billing-dashboard/shop-list/${encodeURIComponent(shop)}`,
};

// plan type → which BILLING_ROUTES function builds its detail page path
// (free plans have no detail page — null)
const PLAN_TYPE_TO_ROUTE_KEY = {
  free: null,
  recurring: "recurring",
  one_time: "oneTime",
  usage: "usage",
  hybrid: "hybrid",
};

/**
 * Resolve the merchant-facing detail page path for a plan, based on its type.
 * Returns null for free plans (no detail page exists).
 * @param {string} planType  one of PLAN_TYPE.* ("free" | "recurring" | "one_time" | "usage" | "hybrid")
 * @param {string} planId
 * @returns {string | null}
 */
export function getPlanDetailPath(planType, planId) {
  const key = PLAN_TYPE_TO_ROUTE_KEY[planType];
  if (!key) return null;
  return BILLING_ROUTES[key](planId);
}
