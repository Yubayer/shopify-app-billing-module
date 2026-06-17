// ─── Subscription Status ──────────────────────────────────────────────────────
// Mirrors Shopify's AppSubscriptionStatus enum exactly.
export const SUBSCRIPTION_STATUS = /** @type {const} */ ({
  PENDING: "PENDING",
  ACTIVE: "ACTIVE",
  TRIAL: "TRIAL",
  CANCELLED: "CANCELLED",
  PAUSED: "PAUSED",
  FROZEN: "FROZEN",
  EXPIRED: "EXPIRED",
  DECLINED: "DECLINED",
});

// Statuses that grant full app access
export const ACTIVE_STATUSES = new Set([
  SUBSCRIPTION_STATUS.ACTIVE,
  SUBSCRIPTION_STATUS.TRIAL,
]);

// Statuses that may grant access during grace period
export const GRACE_ELIGIBLE_STATUSES = new Set([
  SUBSCRIPTION_STATUS.FROZEN,
  SUBSCRIPTION_STATUS.PAUSED,
]);

// ─── Billing Intervals ────────────────────────────────────────────────────────
export const BILLING_INTERVAL = /** @type {const} */ ({
  EVERY_30_DAYS: "EVERY_30_DAYS",
  ANNUAL: "ANNUAL",
});

// ─── One-Time Charge Status ───────────────────────────────────────────────────
export const ONE_TIME_CHARGE_STATUS = /** @type {const} */ ({
  PENDING: "PENDING",
  ACCEPTED: "ACCEPTED",
  DECLINED: "DECLINED",
  EXPIRED: "EXPIRED",
});

// ─── Discount Type ────────────────────────────────────────────────────────────
export const DISCOUNT_TYPE = /** @type {const} */ ({
  FOREVER: "FOREVER",
  LIMITED: "LIMITED",
});

// ─── Audit Events ─────────────────────────────────────────────────────────────
export const BILLING_EVENTS = /** @type {const} */ ({
  // Subscription lifecycle
  SUBSCRIPTION_CREATED: "SUBSCRIPTION_CREATED",
  SUBSCRIPTION_ACTIVATED: "SUBSCRIPTION_ACTIVATED",
  SUBSCRIPTION_CANCELLED: "SUBSCRIPTION_CANCELLED",
  SUBSCRIPTION_UPDATED: "SUBSCRIPTION_UPDATED",
  SUBSCRIPTION_PAUSED: "SUBSCRIPTION_PAUSED",
  SUBSCRIPTION_RESUMED: "SUBSCRIPTION_RESUMED",
  SUBSCRIPTION_UPGRADED: "SUBSCRIPTION_UPGRADED",
  SUBSCRIPTION_DOWNGRADED: "SUBSCRIPTION_DOWNGRADED",
  // Trial
  TRIAL_STARTED: "TRIAL_STARTED",
  TRIAL_ENDED: "TRIAL_ENDED",
  TRIAL_EXTENDED: "TRIAL_EXTENDED",
  // Usage
  USAGE_RECORD_CREATED: "USAGE_RECORD_CREATED",
  USAGE_CAP_WARNING: "USAGE_CAP_WARNING",
  // One-time
  ONE_TIME_CHARGE_CREATED: "ONE_TIME_CHARGE_CREATED",
  ONE_TIME_CHARGE_ACCEPTED: "ONE_TIME_CHARGE_ACCEPTED",
  ONE_TIME_CHARGE_DECLINED: "ONE_TIME_CHARGE_DECLINED",
  ONE_TIME_CHARGE_EXPIRED: "ONE_TIME_CHARGE_EXPIRED",
  // Coupon
  COUPON_REDEEMED: "COUPON_REDEEMED",
  // Webhooks
  WEBHOOK_RECEIVED: "WEBHOOK_RECEIVED",
  DUPLICATE_BLOCKED: "DUPLICATE_BLOCKED",
  // Installation
  APP_INSTALLED: "APP_INSTALLED",
  APP_UNINSTALLED: "APP_UNINSTALLED",
  // Grace period
  GRACE_PERIOD_STARTED: "GRACE_PERIOD_STARTED",
  GRACE_PERIOD_ENDED: "GRACE_PERIOD_ENDED",
});

// ─── Audit Source ─────────────────────────────────────────────────────────────
export const AUDIT_SOURCE = /** @type {const} */ ({
  APP: "app",
  WEBHOOK: "webhook",
});

// ─── GDPR Request Types ───────────────────────────────────────────────────────
export const GDPR_REQUEST_TYPE = /** @type {const} */ ({
  CUSTOMER_DATA_REQUEST: "CUSTOMER_DATA_REQUEST",
  CUSTOMER_REDACT: "CUSTOMER_REDACT",
  SHOP_REDACT: "SHOP_REDACT",
});

// ─── Shopify API ──────────────────────────────────────────────────────────────
export const SHOPIFY_API_VERSION = "2026-04";

// ─── Retry config ─────────────────────────────────────────────────────────────
export const RETRY_CONFIG = {
  maxAttempts: 4,
  baseDelayMs: 1000,
  maxDelayMs: 30_000,
  retryableHttpCodes: new Set([429, 500, 502, 503, 504]),
};

// ─── Grace period default ─────────────────────────────────────────────────────
export const GRACE_PERIOD_DAYS = 3;
