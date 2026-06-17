import db from "../db.server.js";
import {
  CouponNotFoundError,
  CouponExpiredError,
  CouponMaxRedemptionsError,
  CouponAlreadyRedeemedError,
} from "../errors/billing.errors.js";

/**
 * Validate and return a coupon. Throws descriptive errors on failure.
 * Does NOT record a redemption — call redeemCoupon() after successful charge.
 *
 * @param {string} rawCode
 * @param {string} shop
 * @returns {Promise<import("@prisma/client").BillingCoupon>}
 */
export async function validateCoupon(rawCode, shop) {
  const code = rawCode.trim().toUpperCase();
  const now = new Date();

  const coupon = await db.billingCoupon.findFirst({
    where: { code, isActive: true },
  });

  if (!coupon) throw new CouponNotFoundError(code);

  if (coupon.expiresAt && coupon.expiresAt < now) {
    throw new CouponExpiredError(code);
  }

  if (coupon.startsAt && coupon.startsAt > now) {
    throw new CouponNotFoundError(code); // not yet active, treat as not found
  }

  if (
    coupon.maxRedemptions !== null &&
    coupon.redemptionCount >= coupon.maxRedemptions
  ) {
    throw new CouponMaxRedemptionsError(code);
  }

  // Check if this shop already used it
  const existing = await db.billingCouponRedemption.findUnique({
    where: { couponId_shop: { couponId: coupon.id, shop } },
  });
  if (existing) throw new CouponAlreadyRedeemedError(code, shop);

  return coupon;
}

/**
 * Record a coupon redemption after a successful subscription.
 * @param {{ couponId: string, shop: string, subscriptionId: string }} params
 */
export async function redeemCoupon({ couponId, shop, subscriptionId }) {
  return db.$transaction([
    db.billingCouponRedemption.create({
      data: { couponId, shop, subscriptionId },
    }),
    db.billingCoupon.update({
      where: { id: couponId },
      data: { redemptionCount: { increment: 1 }, updatedAt: new Date() },
    }),
  ]);
}

/**
 * Admin: create a coupon.
 * @param {{
 *   code: string, percentage: number,
 *   durationLimitInIntervals?: number|null,
 *   maxRedemptions?: number|null,
 *   startsAt?: Date|null, expiresAt?: Date|null
 * }} data
 */
export async function createCoupon(data) {
  return db.billingCoupon.create({
    data: { ...data, code: data.code.trim().toUpperCase() },
  });
}

/**
 * Get the most recent coupon redemption for a shop.
 * Used in billing page loader to show active coupon status.
 * @param {string} shop
 */
export async function getLatestCouponRedemption(shop) {
  return db.billingCouponRedemption.findFirst({
    where: { shop },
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
    orderBy: { redeemedAt: "desc" },
  });
}
