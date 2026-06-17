import { getPlanById } from "../models/plan.server.js";
import { createSubscription, getActiveSubscription } from "../models/subscription.server.js";
import { createOneTimeCharge } from "../models/oneTimeCharge.server.js";
import { getActiveDiscount } from "../models/discount.server.js";
import { validateCoupon, redeemCoupon } from "../models/coupon.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { generateIdempotencyKey } from "../utils/idempotency.js";
import { toShopifyMoney } from "../utils/money.js";
import { withRetry } from "../utils/retry.js";
import { ShopifyUserError, ShopifyApiError } from "../errors/billing.errors.js";
import { BILLING_EVENTS, SUBSCRIPTION_STATUS } from "../constants/billing.constants.js";
import { BILLING_CONFIG, PLAN_TYPE, isFreePlan, isOneTimePlan, getPlanConfig } from "../config/billing.config.js";

// ─── GraphQL Mutations ────────────────────────────────────────────────────────

const APP_SUBSCRIPTION_CREATE = `#graphql
  mutation AppSubscriptionCreate(
    $name: String!
    $lineItems: [AppSubscriptionLineItemInput!]!
    $returnUrl: URL!
    $trialDays: Int
    $test: Boolean
    $replacementBehavior: AppSubscriptionReplacementBehavior
  ) {
    appSubscriptionCreate(
      name: $name lineItems: $lineItems returnUrl: $returnUrl
      trialDays: $trialDays test: $test replacementBehavior: $replacementBehavior
    ) {
      userErrors { field message }
      confirmationUrl
      appSubscription { id status }
    }
  }
`;

const APP_PURCHASE_ONE_TIME_CREATE = `#graphql
  mutation AppPurchaseOneTimeCreate(
    $name: String!
    $price: MoneyInput!
    $returnUrl: URL!
    $test: Boolean
  ) {
    appPurchaseOneTimeCreate(name: $name price: $price returnUrl: $returnUrl test: $test) {
      userErrors { field message }
      confirmationUrl
      appPurchaseOneTime { id }
    }
  }
`;

// ─── App handle cache ─────────────────────────────────────────────────────────

let _cachedAppHandle = null;

async function getAppHandle(admin) {
  if (_cachedAppHandle) return _cachedAppHandle;
  const res = await admin.graphql(`#graphql
    query { currentAppInstallation { app { handle } } }
  `);
  const json = await res.json();
  const handle = json.data?.currentAppInstallation?.app?.handle;
  if (!handle) throw new Error("Could not fetch app handle from Shopify API");
  _cachedAppHandle = handle;
  return handle;
}

async function buildReturnUrl(admin, shop, path = "/app/billing/return") {
  const handle = await getAppHandle(admin);
  const storeName = shop.replace(".myshopify.com", "");
  return `https://admin.shopify.com/store/${storeName}/apps/${handle}${path}`;
}

// ─── Build line items ─────────────────────────────────────────────────────────

function buildLineItems(plan, discount) {
  const lineItems = [];

  // Recurring base price (for RECURRING and HYBRID)
  if (plan.price > 0) {
    const details = {
      price: toShopifyMoney(plan.price),
      interval: plan.interval,
    };
    if (discount) {
      details.discount = {
        value: { percentage: discount.percentage / 100 },
        ...(discount.durationLimitInIntervals !== null
          ? { durationLimitInIntervals: discount.durationLimitInIntervals }
          : {}),
      };
    }
    lineItems.push({ plan: { appRecurringPricingDetails: details } });
  }

  // Usage line item (for USAGE and HYBRID)
  const planConfig = getPlanConfig(plan.id);
  const usageTerms = planConfig?.usageTerms ?? plan.metadata?.usageTerms;
  if (plan.usageCapped && plan.usageCap && usageTerms) {
    lineItems.push({
      plan: {
        appUsagePricingDetails: {
          cappedAmount: toShopifyMoney(plan.usageCap),
          terms: usageTerms,
        },
      },
    });
  }

  return lineItems;
}

// ─── Main Subscribe ───────────────────────────────────────────────────────────

/**
 * Subscribe a merchant to any plan type.
 *
 * Returns:
 *   { free: true }                              — free plan, no Shopify call
 *   { confirmationUrl, subscriptionId, oneTime: false } — recurring/usage/hybrid
 *   { confirmationUrl, chargeId, oneTime: true }        — one-time purchase
 */
export async function subscribeToPlan({
  admin,
  session,
  planId,
  couponCode,
  replacementBehavior = "STANDARD",
}) {
  const shop = session.shop;
  const plan = await getPlanById(planId);
  const planType = plan.metadata?.type ?? PLAN_TYPE.RECURRING;

  // ── FREE ──────────────────────────────────────────────────────────────────
  if (isFreePlan(plan)) {
    await writeAuditLog({
      shop, event: BILLING_EVENTS.SUBSCRIPTION_CREATED,
      payload: { planId, planName: plan.name, price: 0, free: true },
      sessionId: session.id,
    });
    return { free: true, confirmationUrl: null, subscriptionId: null };
  }

  const testMode = BILLING_CONFIG.testMode;
  const isOneTime = planType === PLAN_TYPE.ONE_TIME;
  const returnUrl = await buildReturnUrl(admin, shop, isOneTime ? "/app/billing/return?type=one_time" : "/app/billing/return");

  // ── ONE-TIME ──────────────────────────────────────────────────────────────
  if (planType === PLAN_TYPE.ONE_TIME) {
    const idempotencyKey = generateIdempotencyKey("one-time", shop);

    const result = await withRetry(async () => {
      const res = await admin.graphql(APP_PURCHASE_ONE_TIME_CREATE, {
        variables: {
          name: plan.name,
          price: toShopifyMoney(plan.price),
          returnUrl,
          test: testMode ? true : undefined,
        },
      });
      const json = await res.json();
      if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));
      const { userErrors, confirmationUrl, appPurchaseOneTime } =
        json.data.appPurchaseOneTimeCreate;
      if (userErrors?.length) throw new ShopifyUserError(userErrors);
      return { confirmationUrl, chargeId: appPurchaseOneTime.id };
    });

    await createOneTimeCharge({
      sessionId: session.id,
      shop,
      shopifyChargeId: result.chargeId,
      name: plan.name,
      price: plan.price,
      returnUrl,
      test: testMode,
      idempotencyKey,
    });

    await writeAuditLog({
      shop, event: BILLING_EVENTS.ONE_TIME_CHARGE_CREATED,
      payload: { planId, planName: plan.name, price: plan.price, shopifyChargeId: result.chargeId },
      sessionId: session.id,
    });

    return { confirmationUrl: result.confirmationUrl, chargeId: result.chargeId, oneTime: true, free: false };
  }

  // ── RECURRING / USAGE / HYBRID ────────────────────────────────────────────

  // Resolve discount
  let discount = null;
  let coupon = null;
  if (couponCode) {
    coupon = await validateCoupon(couponCode, shop);
    discount = { percentage: coupon.percentage, durationLimitInIntervals: coupon.durationLimitInIntervals };
  } else {
    discount = await getActiveDiscount(planId);
  }

  const lineItems = buildLineItems(plan, discount);

  if (lineItems.length === 0) {
    throw new Error(`Plan "${plan.name}" has no valid line items. Check price and usageCap.`);
  }

  const existing = await getActiveSubscription(shop);
  const isChange = !!existing;
  const idempotencyKey = generateIdempotencyKey("subscribe", shop);

  const result = await withRetry(async () => {
    const res = await admin.graphql(APP_SUBSCRIPTION_CREATE, {
      variables: {
        name: plan.name,
        lineItems,
        returnUrl,
        trialDays: plan.trialDays > 0 ? plan.trialDays : undefined,
        test: testMode ? true : undefined,
        replacementBehavior: isChange ? replacementBehavior : undefined,
      },
    });
    const json = await res.json();
    if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));
    const { userErrors, confirmationUrl, appSubscription } = json.data.appSubscriptionCreate;
    if (userErrors?.length) throw new ShopifyUserError(userErrors);
    return { confirmationUrl, appSubscription };
  });

  const subscription = await createSubscription({
    sessionId: session.id, shop,
    shopifySubscriptionId: result.appSubscription.id,
    planId: plan.id, interval: plan.interval, price: plan.price,
    trialEndsAt: plan.trialDays > 0 ? new Date(Date.now() + plan.trialDays * 86_400_000) : null,
    test: testMode, idempotencyKey,
  });

  const event = isChange
    ? existing.plan.price < plan.price ? BILLING_EVENTS.SUBSCRIPTION_UPGRADED : BILLING_EVENTS.SUBSCRIPTION_DOWNGRADED
    : BILLING_EVENTS.SUBSCRIPTION_CREATED;

  await writeAuditLog({
    shop, event,
    payload: { planId, planName: plan.name, planType, price: plan.price, testMode },
    sessionId: session.id, subscriptionId: subscription.id,
  });

  if (plan.trialDays > 0) {
    await writeAuditLog({
      shop, event: BILLING_EVENTS.TRIAL_STARTED,
      payload: { trialDays: plan.trialDays },
      sessionId: session.id, subscriptionId: subscription.id,
    });
  }

  if (coupon) {
    await redeemCoupon({ couponId: coupon.id, shop, subscriptionId: subscription.id });
    await writeAuditLog({
      shop, event: BILLING_EVENTS.COUPON_REDEEMED,
      payload: { couponCode: coupon.code, percentage: coupon.percentage },
      sessionId: session.id, subscriptionId: subscription.id,
    });
  }

  return { confirmationUrl: result.confirmationUrl, subscriptionId: subscription.id, oneTime: false, free: false };
}
