/**
 * ─── Billing Module — Client-safe exports ────────────────────────────────────
 * Import from here in React components and shared code.
 * NO .server.js files here — Vite/React Router will error on client bundle.
 *
 * For server-only code (loaders, actions, webhooks), import from:
 *   "../billing/index.server.js"
 */

// ─── Config (client-safe — only reads env at runtime on server, but the
//     module itself has no Node/Prisma imports so Vite accepts it) ────────────
export {
  BILLING_CONFIG,
  PLANS,
  getPlanConfig,
  getDisplayPlans,
  isFreePlan,
} from "./config/billing.config.js";

// ─── Constants ────────────────────────────────────────────────────────────────
export {
  SUBSCRIPTION_STATUS,
  ACTIVE_STATUSES,
  GRACE_ELIGIBLE_STATUSES,
  BILLING_INTERVAL,
  ONE_TIME_CHARGE_STATUS,
  DISCOUNT_TYPE,
  BILLING_EVENTS,
  AUDIT_SOURCE,
  GDPR_REQUEST_TYPE,
  SHOPIFY_API_VERSION,
  RETRY_CONFIG,
  GRACE_PERIOD_DAYS,
} from "./constants/billing.constants.js";

// ─── Errors (pure JS classes, no Node deps) ───────────────────────────────────
export {
  BillingError,
  ShopifyUserError,
  ShopifyApiError,
  RateLimitError,
  PlanNotFoundError,
  SubscriptionNotFoundError,
  InvalidSubscriptionStatusError,
  CouponNotFoundError,
  CouponExpiredError,
  CouponMaxRedemptionsError,
  CouponAlreadyRedeemedError,
  UsageCapExceededError,
  UsageNotSupportedError,
  AccessDeniedError,
  DuplicateWebhookError,
  IdempotencyConflictError,
} from "./errors/billing.errors.js";

// ─── Money utils (pure JS, no Node deps) ─────────────────────────────────────
export { toCents, toDollars, formatMoney, formatMoneyNoDecimals, toShopifyMoney } from "./utils/money.js";
export { rewriteCapText, rewritePlanCapMentions } from "./utils/planText.js";

// ─── Idempotency utils ────────────────────────────────────────────────────────
// Node.js crypto module use করে — client bundle এ যাওয়া উচিত না
// Server code এ দরকার হলে index.server.js থেকে import করো

// Plan type enum (needed in route components)
export { PLAN_TYPE, isOneTimePlan } from "./config/billing.config.js";

// ─── Feature flags ────────────────────────────────────────────────────────────
export { FEATURES, PLAN_FEATURES } from "./config/billing.config.js";

// ─── Route paths ──────────────────────────────────────────────────────────────
// Single source of truth — never hardcode these paths elsewhere.
export { BILLING_ROUTES, DASHBOARD_ROUTES, getPlanDetailPath } from "./config/routes.config.js";
