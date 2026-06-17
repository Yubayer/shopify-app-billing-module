import { getActiveDiscount } from "../models/discount.server.js";
import { validateCoupon } from "../models/coupon.server.js";

/**
 * Resolve the effective discount input for a Shopify AppSubscriptionCreate mutation.
 * Coupon takes priority over plan-level discount.
 *
 * @param {{ planId: string, shop: string, couponCode?: string }} params
 * @returns {Promise<{
 *   discount: import("@prisma/client").BillingDiscount | import("@prisma/client").BillingCoupon | null,
 *   type: "coupon" | "plan" | null,
 *   shopifyDiscountInput: object | null
 * }>}
 */
export async function resolveDiscount({ planId, shop, couponCode }) {
  // Try coupon first
  if (couponCode) {
    // validateCoupon throws descriptive BillingErrors on failure — let them bubble
    const coupon = await validateCoupon(couponCode, shop);
    return {
      discount: coupon,
      type: "coupon",
      shopifyDiscountInput: buildShopifyDiscountInput(
        coupon.percentage,
        coupon.durationLimitInIntervals
      ),
    };
  }

  // Fall back to plan-level discount
  const planDiscount = await getActiveDiscount(planId);
  if (planDiscount) {
    return {
      discount: planDiscount,
      type: "plan",
      shopifyDiscountInput: buildShopifyDiscountInput(
        planDiscount.percentage,
        planDiscount.durationLimitInIntervals
      ),
    };
  }

  return { discount: null, type: null, shopifyDiscountInput: null };
}

/**
 * Build the discount object for Shopify's appRecurringPricingDetails.
 * @param {number} percentage   e.g. 20 = 20%
 * @param {number | null} durationLimitInIntervals
 */
function buildShopifyDiscountInput(percentage, durationLimitInIntervals) {
  return {
    value: { percentage: percentage / 100 }, // Shopify expects 0.0–1.0
    ...(durationLimitInIntervals !== null
      ? { durationLimitInIntervals }
      : {}),
  };
}
