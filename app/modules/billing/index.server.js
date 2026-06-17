/**
 * ─── Billing Module — Server-only exports ────────────────────────────────────
 *
 * এই file থেকে import করো: loaders, actions, webhook handlers, server utilities।
 * React component এ কখনো import করবে না — Vite error দেবে।
 *
 * Client-safe code এর জন্য:
 *   import { ... } from "../modules/billing/index.js"
 *
 * ব্যবহার:
 *   import { subscribeToPlan, getActivePlans } from "../modules/billing/index.server.js";
 */

// Client-safe index এর সব export এখানেও পাওয়া যাবে
// (PLANS, BILLING_CONFIG, FEATURES, PLAN_FEATURES, formatMoney, constants, errors ইত্যাদি)
export * from "./index.js";

// ─── Plan Model ───────────────────────────────────────────────────────────────
// DB থেকে plan data পড়া ও লেখার জন্য
export {
  /** সব active plan list করে (discounts সহ) */
  getActivePlans,
  /** ID দিয়ে একটা plan খোঁজে, না পেলে PlanNotFoundError throw করে */
  getPlanById,
  /** Plan upsert করে — app setup বা seeding এ ব্যবহার হয় */
  upsertPlan,
  /** Plan deactivate করে — existing subscriber এর plan অক্ষুণ্ণ থাকে */
  deactivatePlan,
} from "./models/plan.server.js";

// ─── Subscription Model ───────────────────────────────────────────────────────
// Merchant এর subscription state DB তে manage করার জন্য
export {
  /** Shop এর active/trial subscription return করে, না থাকলে null */
  getActiveSubscription,
  /**
   * Active subscription সব details সহ return করে:
   * plan config (features, description), active discount, coupon, usage total।
   * Route loader এ UI render করার সময় ব্যবহার করো।
   * Internal check (webhook, service) এ getActiveSubscription ব্যবহার করো।
   */
  getActiveSubscriptionWithDetails,
  /** Shopify GID দিয়ে subscription খোঁজে */
  getSubscriptionByShopifyId,
  /** Internal DB id দিয়ে subscription খোঁজে */
  getSubscriptionById,
  /** নতুন subscription record তৈরি করে (PENDING status এ) */
  createSubscription,
  /** Subscription fields update করে */
  updateSubscription,
  /** Shop এর সব non-cancelled subscription cancel করে — uninstall বা upgrade এ ব্যবহার হয় */
  cancelShopSubscriptions,
  /** Usage line item সহ subscription return করে — appUsageRecordCreate এর জন্য দরকার */
  getSubscriptionWithUsageLineItem,
  /**
   * Subscription-এ একটা dismissible notice (banner) যোগ করে — metadata.notices তে stored।
   * Generic: cap-update-pending, trial-extended, যেকোনো future notification-এর জন্য reusable।
   */
  addSubscriptionNotice,
  /** Notice id দিয়ে notice remove করে — merchant dismiss করলে call করো */
  dismissSubscriptionNotice,
} from "./models/subscription.server.js";

// ─── Usage Model ──────────────────────────────────────────────────────────────
// Metered billing এর usage record manage করার জন্য (USAGE / HYBRID plan)
export {
  /** Shopify তে report করার পর usage record DB তে save করে */
  createUsageRecord,
  /** Current billing period এ মোট usage (cents) return করে */
  getUsageTotal,
  /** Subscription এর usage records list করে */
  listUsageRecords,
} from "./models/usage.server.js";

// ─── One-time Charge Model ────────────────────────────────────────────────────
// Single purchase (lifetime) charge manage করার জন্য
export {
  /** One-time charge record তৈরি করে */
  createOneTimeCharge,
  /** Charge status update করে (ACCEPTED / DECLINED) */
  updateOneTimeChargeStatus,
  /** Shopify charge ID দিয়ে charge খোঁজে */
  getOneTimeChargeByShopifyId,
  /** Shop এর সব one-time charge list করে */
  listOneTimeCharges,
} from "./models/oneTimeCharge.server.js";

// ─── Installation Model ───────────────────────────────────────────────────────
// App install/uninstall lifecycle track করার জন্য
export {
  /** App install record করে (re-install safe — upsert) */
  recordInstall,
  /** App uninstall record করে */
  recordUninstall,
  /** Shop এ app install আছে কিনা check করে */
  isInstalled,
  /** মোট active installation count return করে */
  countActiveInstallations,
} from "./models/installation.server.js";

// ─── Discount Model ───────────────────────────────────────────────────────────
// Plan-level percentage discount manage করার জন্য
// Shopify Billing API শুধু percentage discount support করে
export {
  /** Plan এর currently active discount return করে, না থাকলে null */
  getActiveDiscount,
  /** নতুন plan-level discount তৈরি করে */
  createDiscount,
  /** Discount deactivate করে */
  deactivateDiscount,
} from "./models/discount.server.js";

// ─── Coupon Model ─────────────────────────────────────────────────────────────
// Merchant-redeemable coupon code manage করার জন্য
// Shopify native coupon support নেই — আমরা নিজেরাই manage করি
export {
  /**
   * Coupon validate করে এবং return করে।
   * Expired, max redemption, already used হলে descriptive error throw করে।
   * Redemption record করে না — subscribe এর পর redeemCoupon() call করো।
   */
  validateCoupon,
  /** Coupon redemption record করে এবং redemptionCount বাড়ায় */
  redeemCoupon,
  /** নতুন coupon তৈরি করে (admin থেকে) */
  createCoupon,
  /** Shop এর সর্বশেষ coupon redemption return করে — billing page loader এ ব্যবহার হয় */
  getLatestCouponRedemption,
} from "./models/coupon.server.js";

// ─── Audit Log Model ──────────────────────────────────────────────────────────
// Billing activity এর immutable event log — কখনো update বা delete হয় না
export {
  /** Audit log entry লেখে — প্রতিটা billing state change এ call করো */
  writeAuditLog,
  /** Shop এর audit logs list করে */
  getAuditLogs,
} from "./models/audit.server.js";

// ─── Admin User Model ─────────────────────────────────────────────────────────
// Billing admin dashboard এর user management
// Email/password নেই — shop domain based authentication
export {
  /** সব admin user list করে */
  listAdminUsers,
  /** Shop domain দিয়ে admin user খোঁজে */
  getAdminUserByShop,
  /** নতুন admin user তৈরি করে */
  createAdminUser,
  /** Array of shop domains থেকে bulk admin user তৈরি করে */
  createAdminUsersFromList,
  /** Admin user deactivate করে */
  deactivateAdminUser,
  /** Admin user reactivate করে */
  reactivateAdminUser,
} from "./models/adminUser.server.js";

// ─── Billing Config Model ─────────────────────────────────────────────────────
// Runtime configurable settings — global default বা per-shop override
// Known keys: grace_period_days, allow_free_plan, billing_test_mode,
//             trial_warning_days, usage_warning_percent
export {
  /** Key দিয়ে config value পড়ে — shop দিলে per-shop override check করে, না পেলে global */
  getConfig,
  /** Config value set করে */
  setConfig,
  /** Config value delete করে */
  deleteConfig,
  /** Shop এর সব config list করে */
  listConfigs,
  /** সব global (shop=null) config list করে */
  getAllGlobalConfigs,
  /** Default config values — DB তে না থাকলে এগুলো fallback হিসেবে ব্যবহার হয় */
  CONFIG_DEFAULTS,
} from "./models/billingConfig.server.js";

// ─── Subscribe Service ────────────────────────────────────────────────────────
// Shopify Billing API এ subscription বা charge তৈরি করে
export {
  /**
   * Merchant কে যেকোনো plan type এ subscribe করায়।
   *
   * Return values:
   *   { free: true }                                    — free plan, Shopify call নেই
   *   { confirmationUrl, subscriptionId, oneTime: false } — recurring/usage/hybrid
   *   { confirmationUrl, chargeId, oneTime: true }        — one-time purchase
   *
   * Merchant কে confirmationUrl এ redirect করতে হবে Shopify approval এর জন্য।
   */
  subscribeToPlan,
} from "./services/subscribe.server.js";

// ─── Cancel Service ───────────────────────────────────────────────────────────
export {
  /**
   * Active subscription cancel করে Shopify API এর মাধ্যমে।
   * prorate: true  → immediately cancel + remaining days refund
   * prorate: false → billing period শেষে cancel, refund নেই
   */
  cancelSubscription,
  /**
   * App uninstall এ call হয় — webhook থেকে, তাই admin API নেই।
   * শুধু DB update করে (Shopify নিজেই subscription cancel করে দেয়)।
   */
  handleUninstall,
} from "./services/cancel.server.js";

// ─── Usage Service ────────────────────────────────────────────────────────────
export {
  /**
   * Metered usage Shopify এ report করে এবং DB তে record রাখে।
   * USAGE বা HYBRID plan এ ব্যবহার হয়।
   * subscription.metadata.usageLineItemId না থাকলে error throw করে।
   */
  reportUsage,
} from "./services/usage.service.server.js";

// ─── One-time Charge Service ──────────────────────────────────────────────────
export {
  /** Shopify তে one-time charge তৈরি করে, confirmationUrl return করে */
  createCharge,
  /** Return URL থেকে charge accept করে DB update করে */
  acceptCharge,
} from "./services/oneTimeCharge.service.server.js";

// ─── Discount Service ─────────────────────────────────────────────────────────
export {
  /**
   * Subscribe করার সময় effective discount resolve করে।
   * Priority: coupon code > plan-level discount > কিছু নেই
   * Shopify mutation এর জন্য shopifyDiscountInput তৈরি করে দেয়।
   */
  resolveDiscount,
} from "./services/discount.service.server.js";

// ─── Grace Period Service ─────────────────────────────────────────────────────
// Payment failure এর পর merchant কে extra access দেওয়ার জন্য
export {
  /** Grace period শুরু করে (FROZEN subscription এ) */
  startGracePeriod,
  /** Grace period শেষ করে (payment resume হলে) */
  endGracePeriod,
  /** Subscription এখনো grace period এ আছে কিনা check করে */
  isInGracePeriod,
} from "./services/grace.server.js";

// ─── Cap Update Service ───────────────────────────────────────────────────────
export {
  /**
   * Usage subscription এর capped amount update করে।
   * Shopify merchant approval লাগে — confirmationUrl return করে।
   * Merchant কে সেই URL এ redirect করতে হবে।
   */
  updateCappedAmount,
} from "./services/capUpdate.server.js";

// ─── Trial Extension Service ──────────────────────────────────────────────────
export {
  /**
   * Existing subscription এর trial period extend করে (admin/support action)।
   * Shopify-র appSubscriptionTrialExtend mutation ব্যবহার করে — 1 থেকে 1000 দিন।
   * trialEndsAt Shopify-র returned trialDays/createdAt থেকে authoritative ভাবে calculate হয়।
   */
  extendTrial,
} from "./services/trialExtend.server.js";

// ─── Billing Guard ────────────────────────────────────────────────────────────
// Route loader এ access control এর জন্য
export {
  /**
   * Active subscription না থাকলে redirectTo তে redirect করে।
   * FREE plan, ONE_TIME charge, grace period সব handle করে।
   * options.redirectTo: default BILLING_ROUTES.PRICING ("/app/plan-and-pricing")
   * options.requiredPlanId: specific plan require করতে চাইলে
   */
  requireActiveSubscription,
  /**
   * Feature key দিয়ে access check করে — redirect করে না, boolean return করে।
   * UI তে conditionally feature দেখানোর জন্য ব্যবহার করো।
   * Feature keys: FEATURES.* (billing.config.js থেকে import করো)
   */
  hasFeatureAccess,
} from "./guards/billing.guard.server.js";

// ─── Webhook Handlers ─────────────────────────────────────────────────────────
// Shopify webhook route থেকে call হয়
export {
  /** app_subscriptions/update webhook handle করে — status sync, usageLineItemId save */
  handleSubscriptionUpdate,
} from "./webhooks/handlers/subscriptionUpdate.js";

export {
  /** app/uninstalled webhook handle করে — installation mark + subscription cancel */
  handleAppUninstalled,
} from "./webhooks/handlers/appUninstalled.js";

export {
  /**
   * APP_SUBSCRIPTIONS_APPROACHING_CAPPED_AMOUNT webhook handle করে।
   * Usage subscription-এর balance 90% capped amount cross করলে fire হয়।
   * শুধু audit log লেখে — merchant notification (email/Slack) নিজে hook করতে হবে।
   */
  handleUsageApproachingCap,
} from "./webhooks/handlers/usageApproachingCap.js";

export {
  /**
   * APP_PURCHASES_ONE_TIME_UPDATE webhook handle করে।
   * One-time charge status sync-এর safety net — return URL polling miss হলেও কাজ করে।
   */
  handleOneTimePurchaseUpdate,
} from "./webhooks/handlers/oneTimePurchaseUpdate.js";

export {
  /** GDPR: customers/data_request webhook handle করে */
  handleCustomerDataRequest,
} from "./webhooks/handlers/gdpr/customerDataRequest.js";

export {
  /** GDPR: customers/redact webhook handle করে */
  handleCustomerRedact,
} from "./webhooks/handlers/gdpr/customerRedact.js";

export {
  /** GDPR: shop/redact webhook handle করে */
  handleShopRedact,
} from "./webhooks/handlers/gdpr/shopRedact.js";

// ─── Server Utils ─────────────────────────────────────────────────────────────
export {
  /** Async function retry করে — rate limit বা transient error এ কাজে আসে */
  withRetry,
} from "./utils/retry.js";

export {
  /**
   * Webhook deduplication — Shopify একই webhook একাধিকবার পাঠাতে পারে।
   * X-Shopify-Webhook-Id header value দিয়ে duplicate block করে।
   * Duplicate হলে DuplicateWebhookError throw করে।
   */
  deduplicateWebhook,
} from "./utils/webhook.dedup.server.js";

// ─── Idempotency Utils ────────────────────────────────────────────────────────
// Node.js crypto use করে তাই server-only
export {
  /** Unique idempotency key generate করে — charge, usage, subscription create এ ব্যবহার করো */
  generateIdempotencyKey,
  /** Same inputs থেকে same key — retry করার সময় Shopify duplicate block করবে */
  deterministicKey,
} from "./utils/idempotency.js";
