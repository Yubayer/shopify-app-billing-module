// ─── Base Billing Error ───────────────────────────────────────────────────────
export class BillingError extends Error {
  /**
   * @param {string} message
   * @param {{ code?: string, cause?: unknown, context?: Record<string, unknown> }} [options]
   */
  constructor(message, options = {}) {
    super(message, { cause: options.cause });
    this.name = "BillingError";
    this.code = options.code ?? "BILLING_ERROR";
    this.context = options.context ?? {};
  }
}

// ─── Shopify API Errors ───────────────────────────────────────────────────────

/** Shopify returned userErrors in a mutation response */
export class ShopifyUserError extends BillingError {
  /** @param {{ field?: string[], message: string }[]} userErrors */
  constructor(userErrors) {
    const messages = userErrors.map((e) => e.message).join("; ");
    super(`Shopify rejected the request: ${messages}`, {
      code: "SHOPIFY_USER_ERROR",
      context: { userErrors },
    });
    this.name = "ShopifyUserError";
    this.userErrors = userErrors;
  }
}

/** Shopify API returned a non-2xx HTTP response */
export class ShopifyApiError extends BillingError {
  /** @param {number} status @param {string} [body] */
  constructor(status, body) {
    super(`Shopify API responded with HTTP ${status}`, {
      code: "SHOPIFY_API_ERROR",
      context: { status, body },
    });
    this.name = "ShopifyApiError";
    this.status = status;
  }
}

/** Rate limit hit after all retries exhausted */
export class RateLimitError extends BillingError {
  constructor() {
    super("Shopify rate limit exceeded — all retry attempts exhausted", {
      code: "RATE_LIMIT_EXHAUSTED",
    });
    this.name = "RateLimitError";
  }
}

// ─── Subscription Errors ──────────────────────────────────────────────────────

/** Plan lookup failed */
export class PlanNotFoundError extends BillingError {
  /** @param {string} planId */
  constructor(planId) {
    super(`Billing plan not found: ${planId}`, {
      code: "PLAN_NOT_FOUND",
      context: { planId },
    });
    this.name = "PlanNotFoundError";
  }
}

/** Subscription lookup failed */
export class SubscriptionNotFoundError extends BillingError {
  /** @param {string} shop */
  constructor(shop) {
    super(`No active subscription found for shop: ${shop}`, {
      code: "SUBSCRIPTION_NOT_FOUND",
      context: { shop },
    });
    this.name = "SubscriptionNotFoundError";
  }
}

/** Attempt to perform action on wrong subscription status */
export class InvalidSubscriptionStatusError extends BillingError {
  /** @param {string} current @param {string[]} expected */
  constructor(current, expected) {
    super(
      `Invalid subscription status "${current}". Expected one of: ${expected.join(", ")}`,
      {
        code: "INVALID_SUBSCRIPTION_STATUS",
        context: { current, expected },
      }
    );
    this.name = "InvalidSubscriptionStatusError";
  }
}

/** Trial extension days outside Shopify's allowed 1–1000 range */
export class InvalidTrialExtensionError extends BillingError {
  /** @param {number} days */
  constructor(days) {
    super(
      `Trial extension days must be an integer between 1 and 1000, got: ${days}`,
      { code: "INVALID_TRIAL_EXTENSION", context: { days } }
    );
    this.name = "InvalidTrialExtensionError";
  }
}

// ─── Coupon Errors ────────────────────────────────────────────────────────────

export class CouponNotFoundError extends BillingError {
  /** @param {string} code */
  constructor(code) {
    super(`Coupon code not found: ${code}`, {
      code: "COUPON_NOT_FOUND",
      context: { code },
    });
    this.name = "CouponNotFoundError";
  }
}

export class CouponExpiredError extends BillingError {
  /** @param {string} code */
  constructor(code) {
    super(`Coupon code has expired: ${code}`, {
      code: "COUPON_EXPIRED",
      context: { code },
    });
    this.name = "CouponExpiredError";
  }
}

export class CouponMaxRedemptionsError extends BillingError {
  /** @param {string} code */
  constructor(code) {
    super(`Coupon code has reached its maximum redemptions: ${code}`, {
      code: "COUPON_MAX_REDEMPTIONS",
      context: { code },
    });
    this.name = "CouponMaxRedemptionsError";
  }
}

export class CouponAlreadyRedeemedError extends BillingError {
  /** @param {string} code @param {string} shop */
  constructor(code, shop) {
    super(`Shop "${shop}" has already redeemed coupon: ${code}`, {
      code: "COUPON_ALREADY_REDEEMED",
      context: { code, shop },
    });
    this.name = "CouponAlreadyRedeemedError";
  }
}

// ─── Usage Errors ─────────────────────────────────────────────────────────────

export class UsageCapExceededError extends BillingError {
  constructor() {
    super("Usage charge would exceed the billing cap for this cycle", {
      code: "USAGE_CAP_EXCEEDED",
    });
    this.name = "UsageCapExceededError";
  }
}

export class UsageNotSupportedError extends BillingError {
  /** @param {string} shop */
  constructor(shop) {
    super(`Shop "${shop}" does not have a usage-capped subscription`, {
      code: "USAGE_NOT_SUPPORTED",
      context: { shop },
    });
    this.name = "UsageNotSupportedError";
  }
}

// ─── Guard Errors ─────────────────────────────────────────────────────────────

export class AccessDeniedError extends BillingError {
  /** @param {string} [reason] */
  constructor(reason = "No active subscription") {
    super(`Access denied: ${reason}`, {
      code: "ACCESS_DENIED",
      context: { reason },
    });
    this.name = "AccessDeniedError";
  }
}

// ─── Webhook Errors ───────────────────────────────────────────────────────────

export class DuplicateWebhookError extends BillingError {
  /** @param {string} shopifyId */
  constructor(shopifyId) {
    super(`Duplicate webhook blocked: ${shopifyId}`, {
      code: "DUPLICATE_WEBHOOK",
      context: { shopifyId },
    });
    this.name = "DuplicateWebhookError";
  }
}

// ─── Idempotency Errors ───────────────────────────────────────────────────────

export class IdempotencyConflictError extends BillingError {
  /** @param {string} key */
  constructor(key) {
    super(`Idempotency key already used: ${key}`, {
      code: "IDEMPOTENCY_CONFLICT",
      context: { key },
    });
    this.name = "IdempotencyConflictError";
  }
}
