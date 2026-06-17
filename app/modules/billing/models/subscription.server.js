import db from "../db.server.js";
import {
  ACTIVE_STATUSES,
  SUBSCRIPTION_STATUS,
} from "../constants/billing.constants.js";
import { PLANS, getPlanConfig } from "../config/billing.config.js";
import { formatMoney } from "../utils/money.js";

/**
 * Find the current active/trial subscription for a shop.
 * Returns null if none exists.
 * @param {string} shop
 */
export async function getActiveSubscription(shop) {
  return db.billingSubscription.findFirst({
    where: {
      shop,
      status: { in: [...ACTIVE_STATUSES] },
    },
    include: { plan: true },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Find active subscription with full details:
 * - plan config (features, description, billingNote, usageTerms) merged from PLANS
 * - active plan-level discount
 * - coupon redemption used on this subscription
 * - usage total for current period (usage/hybrid plans only)
 *
 * Use this in route loaders when UI needs full plan info.
 * Use getActiveSubscription() for internal checks (webhooks, services).
 *
 * @param {string} shop
 * @returns {Promise<object|null>}
 */
export async function getActiveSubscriptionWithDetails(shop) {
  const subscription = await db.billingSubscription.findFirst({
    where: {
      shop,
      status: { in: [...ACTIVE_STATUSES] },
    },
    include: {
      plan: {
        include: {
          discounts: {
            where: {
              isActive: true,
              OR: [{ startsAt: null }, { startsAt: { lte: new Date() } }],
              AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }],
            },
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!subscription) return null;

  // Per-subscription cap override (see effectiveUsageCap doc comment in
  // prisma/schema/billing.prisma) — falls back to the plan's shared
  // template cap for subscriptions created before this field existed.
  const effectiveCap = subscription.effectiveUsageCap ?? subscription.plan.usageCap;

  // ── Merge PLANS config into plan ──────────────────────────────────────────
  const planConfig = getPlanConfig(subscription.plan.id) ?? {};
  const activeDiscount = subscription.plan.discounts?.[0] ?? null;

  const discountedPrice = activeDiscount
    ? Math.round(subscription.plan.price * (1 - activeDiscount.percentage / 100))
    : null;

  const mergedPlan = {
    // DB fields
    id:          subscription.plan.id,
    name:        subscription.plan.name,
    price:       subscription.plan.price,
    interval:    subscription.plan.interval,
    usageCapped: subscription.plan.usageCapped,
    usageCap:    subscription.plan.usageCap,
    isActive:    subscription.plan.isActive,
    currency:    subscription.plan.currency,
    // Config fields (merged from PLANS)
    type:        planConfig.type        ?? subscription.plan.metadata?.type        ?? "recurring",
    features:    planConfig.features    ?? subscription.plan.metadata?.features    ?? [],
    description: planConfig.description ?? subscription.plan.metadata?.description ?? "",
    billingNote: planConfig.billingNote ?? subscription.plan.metadata?.billingNote ?? "",
    usageTerms:  planConfig.usageTerms  ?? subscription.plan.metadata?.usageTerms  ?? null,
    recommended: planConfig.recommended ?? false,
    // Formatted
    priceFormatted: formatMoney(subscription.plan.price, subscription.plan.currency),
    // This subscription's actual effective cap — NOT the plan template's,
    // since an admin cap-update may have given this one merchant a
    // different value than other subscribers on the same plan.
    capFormatted:   effectiveCap
      ? formatMoney(effectiveCap, subscription.plan.currency)
      : null,
    // Active discount
    activeDiscount: activeDiscount ? {
      id:                       activeDiscount.id,
      percentage:               activeDiscount.percentage,
      type:                     activeDiscount.type,
      durationLimitInIntervals: activeDiscount.durationLimitInIntervals,
      expiresAt:                activeDiscount.expiresAt?.toISOString() ?? null,
      discountedPrice,
      discountedPriceFormatted: formatMoney(discountedPrice, subscription.plan.currency),
    } : null,
  };

  // ── Coupon redemption used on this subscription ───────────────────────────
  const couponRedemption = await db.billingCouponRedemption.findFirst({
    where: { subscriptionId: subscription.id },
    include: {
      coupon: {
        select: {
          code:                     true,
          percentage:               true,
          durationLimitInIntervals: true,
          expiresAt:                true,
        },
      },
    },
  });

  // ── Usage total for current period ────────────────────────────────────────
  let usageTotal = null;
  let usageTotalFormatted = null;
  let usageRemaining = null;
  let usageRemainingFormatted = null;

  if (subscription.plan.usageCapped) {
    const periodStart = subscription.currentPeriodStart ?? subscription.createdAt;
    const result = await db.billingUsageRecord.aggregate({
      where: {
        subscriptionId: subscription.id,
        createdAt: { gte: periodStart },
      },
      _sum: { price: true },
    });
    usageTotal = result._sum.price ?? 0;
    usageTotalFormatted = formatMoney(usageTotal, subscription.plan.currency);

    if (effectiveCap !== null) {
      usageRemaining = Math.max(0, effectiveCap - usageTotal);
      usageRemainingFormatted = formatMoney(usageRemaining, subscription.plan.currency);
    }
  }

  return {
    // Subscription fields
    id:                   subscription.id,
    shop:                 subscription.shop,
    status:               subscription.status,
    shopifySubscriptionId: subscription.shopifySubscriptionId,
    interval:             subscription.interval,
    price:                subscription.price,
    currency:             subscription.currency,
    trialEndsAt:          subscription.trialEndsAt?.toISOString()          ?? null,
    currentPeriodStart:   subscription.currentPeriodStart?.toISOString()   ?? null,
    currentPeriodEnd:     subscription.currentPeriodEnd?.toISOString()      ?? null,
    cancelledAt:          subscription.cancelledAt?.toISOString()           ?? null,
    gracePeriodEndsAt:    subscription.gracePeriodEndsAt?.toISOString()     ?? null,
    test:                 subscription.test,
    metadata:             subscription.metadata,
    notices:              subscription.metadata?.notices ?? [],
    pendingCapAmount:     subscription.pendingCapAmount,
    pendingCapUpdatedAt:  subscription.pendingCapUpdatedAt?.toISOString() ?? null,
    createdAt:            subscription.createdAt.toISOString(),
    // Merged plan
    plan: mergedPlan,
    // Coupon applied on this subscription
    coupon: couponRedemption ? {
      code:                     couponRedemption.coupon.code,
      percentage:               couponRedemption.coupon.percentage,
      durationLimitInIntervals: couponRedemption.coupon.durationLimitInIntervals,
      expiresAt:                couponRedemption.coupon.expiresAt?.toISOString() ?? null,
    } : null,
    // Usage (null for non-usage plans)
    usage: subscription.plan.usageCapped ? {
      total:              usageTotal,
      totalFormatted:     usageTotalFormatted,
      cap:                effectiveCap,
      capFormatted:       mergedPlan.capFormatted,
      remaining:          usageRemaining,
      remainingFormatted: usageRemainingFormatted,
      percentUsed:        effectiveCap
        ? Math.min(100, Math.round((usageTotal / effectiveCap) * 100))
        : null,
    } : null,
  };
}

/**
 * Find any subscription by Shopify's GID.
 * @param {string} shopifySubscriptionId
 */
export async function getSubscriptionByShopifyId(shopifySubscriptionId) {
  return db.billingSubscription.findUnique({
    where: { shopifySubscriptionId },
    include: { plan: true },
  });
}

/**
 * Find subscription by internal id.
 * @param {string} id
 */
export async function getSubscriptionById(id) {
  return db.billingSubscription.findUnique({
    where: { id },
    include: { plan: true },
  });
}

/**
 * Create a new subscription record (PENDING status).
 */
export async function createSubscription(data) {
  return db.billingSubscription.create({
    data: {
      ...data,
      status:   SUBSCRIPTION_STATUS.PENDING,
      currency: data.currency ?? "USD",
      test:     data.test     ?? false,
    },
  });
}

/**
 * Update subscription fields.
 * @param {string} id
 * @param {object} data
 */
export async function updateSubscription(id, data) {
  return db.billingSubscription.update({
    where: { id },
    data: { ...data, updatedAt: new Date() },
  });
}

/**
 * ─── Billing Notices ──────────────────────────────────────────────────────────
 * Generic, dismissible banners shown on the merchant-facing billing pages —
 * stored in subscription.metadata.notices (reuses the existing JSON field,
 * no migration needed). Used for things like "your usage cap update is
 * pending approval", but the shape is generic enough to reuse for any future
 * notification (e.g. "your trial was extended").
 */

/**
 * @param {string} subscriptionId
 * @param {{
 *   type: string,           e.g. "CAP_PENDING_APPROVAL"
 *   tone?: "info"|"warning"|"success"|"critical",
 *   message: string,
 *   actionUrl?: string,
 *   actionLabel?: string,
 * }} notice
 */
export async function addSubscriptionNotice(subscriptionId, notice) {
  const subscription = await getSubscriptionById(subscriptionId);
  if (!subscription) throw new Error(`Subscription not found: ${subscriptionId}`);

  const existingNotices = subscription.metadata?.notices ?? [];
  const newNotice = {
    id: `${notice.type}-${Date.now()}`,
    tone: "info",
    createdAt: new Date().toISOString(),
    ...notice,
  };

  return updateSubscription(subscriptionId, {
    metadata: { ...subscription.metadata, notices: [...existingNotices, newNotice] },
  });
}

/**
 * @param {string} subscriptionId
 * @param {string} noticeId
 */
export async function dismissSubscriptionNotice(subscriptionId, noticeId) {
  const subscription = await getSubscriptionById(subscriptionId);
  if (!subscription) throw new Error(`Subscription not found: ${subscriptionId}`);

  const remaining = (subscription.metadata?.notices ?? []).filter((n) => n.id !== noticeId);
  return updateSubscription(subscriptionId, {
    metadata: { ...subscription.metadata, notices: remaining },
  });
}

/**
 * Cancel ALL non-cancelled subscriptions for a shop.
 * @param {string} shop
 * @param {Date} [cancelledAt]
 */
export async function cancelShopSubscriptions(shop, cancelledAt = new Date()) {
  return db.billingSubscription.updateMany({
    where: {
      shop,
      status: {
        notIn: [SUBSCRIPTION_STATUS.CANCELLED, SUBSCRIPTION_STATUS.EXPIRED],
      },
    },
    data: {
      status: SUBSCRIPTION_STATUS.CANCELLED,
      cancelledAt,
      updatedAt: new Date(),
    },
  });
}

/**
 * Get a subscription + its usage line item Shopify ID.
 * @param {string} shop
 */
export async function getSubscriptionWithUsageLineItem(shop) {
  return db.billingSubscription.findFirst({
    where: {
      shop,
      status:  { in: [...ACTIVE_STATUSES] },
      plan:    { usageCapped: true },
    },
    include: { plan: true },
    orderBy: { createdAt: "desc" },
  });
}
