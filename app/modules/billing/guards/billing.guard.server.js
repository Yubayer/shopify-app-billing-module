import { getActiveSubscription } from "../models/subscription.server.js";
import { listOneTimeCharges } from "../models/oneTimeCharge.server.js";
import { isInGracePeriod } from "../services/grace.server.js";
import {
  ACTIVE_STATUSES,
  GRACE_ELIGIBLE_STATUSES,
  ONE_TIME_CHARGE_STATUS,
  SUBSCRIPTION_STATUS,
} from "../constants/billing.constants.js";
import { BILLING_CONFIG, PLAN_FEATURES } from "../config/billing.config.js";
import { BILLING_ROUTES } from "../config/routes.config.js";

/**
 * ─── Billing Guard ────────────────────────────────────────────────────────────
 * Require an active subscription. Redirects if not found.
 *
 * Also handles:
 *  - CANCELLED + currentPeriodEnd in the future → still allow (prorate:false case)
 *  - FREE plan bypass
 *  - ONE_TIME (lifetime) charge bypass
 *
 * @param {import("@shopify/shopify-api").Session} session
 * @param {{ redirectTo?: string, requiredPlanId?: string }} [options]
 * @throws {Response} 302 redirect if no access
 */
export async function requireActiveSubscription(session, options = {}) {
  const { redirectTo = BILLING_ROUTES.PRICING, requiredPlanId } = options;
  const shop = session.shop;

  const subscription = await getActiveSubscription(shop);

  if (subscription) {
    const { status } = subscription;

    // Active or trial → allow
    if (ACTIVE_STATUSES.has(status)) {
      if (requiredPlanId && subscription.planId !== requiredPlanId) {
        throw new Response(null, { status: 302, headers: { Location: redirectTo } });
      }
      return subscription;
    }

    // ── Bug fix #5: CANCELLED but still within paid period (prorate:false) ──
    // Merchant cancelled but billing period hasn't ended yet — still allow access.
    if (
      status === SUBSCRIPTION_STATUS.CANCELLED &&
      subscription.currentPeriodEnd &&
      new Date(subscription.currentPeriodEnd) > new Date()
    ) {
      if (requiredPlanId && subscription.planId !== requiredPlanId) {
        throw new Response(null, { status: 302, headers: { Location: redirectTo } });
      }
      return subscription;
    }

    // Frozen/paused → check grace period
    if (GRACE_ELIGIBLE_STATUSES.has(status)) {
      if (isInGracePeriod(subscription)) return subscription;
      throw new Response(null, { status: 302, headers: { Location: redirectTo } });
    }
  }

  // ── One-time (lifetime) purchases ─────────────────────────────────────────
  const charges = await listOneTimeCharges(shop);
  const hasAcceptedCharge = charges.some(
    (c) => c.status === ONE_TIME_CHARGE_STATUS.ACCEPTED
  );
  if (hasAcceptedCharge) return { oneTime: true };

  // ── Free plan fallback ────────────────────────────────────────────────────
  if (BILLING_CONFIG.allowFreePlan && !requiredPlanId) return null;

  // ── Block ─────────────────────────────────────────────────────────────────
  throw new Response(null, { status: 302, headers: { Location: redirectTo } });
}

/**
 * Check if a shop has access to a specific feature.
 * Feature keys are defined in FEATURES (billing.config.js).
 *
 * - One-time (lifetime) buyers get ALL features.
 * - Otherwise checks PLAN_FEATURES[planId].
 * - CANCELLED but within paid period → still has feature access.
 *
 * @param {import("@shopify/shopify-api").Session} session
 * @param {string} featureKey   — use FEATURES.* constants
 * @returns {Promise<boolean>}
 */
export async function hasFeatureAccess(session, featureKey) {
  try {
    const shop = session.shop;

    // One-time buyers get everything
    const charges = await listOneTimeCharges(shop);
    if (charges.some((c) => c.status === ONE_TIME_CHARGE_STATUS.ACCEPTED)) {
      return true;
    }

    const subscription = await getActiveSubscription(shop);
    if (!subscription) return false;

    const { status } = subscription;

    // Must be active, trial, or cancelled-within-period
    const isAccessible =
      ACTIVE_STATUSES.has(status) ||
      (status === SUBSCRIPTION_STATUS.CANCELLED &&
        subscription.currentPeriodEnd &&
        new Date(subscription.currentPeriodEnd) > new Date());

    if (!isAccessible) return false;

    const planFeatures = PLAN_FEATURES[subscription.planId] ?? [];
    return planFeatures.includes(featureKey);
  } catch {
    return false;
  }
}
