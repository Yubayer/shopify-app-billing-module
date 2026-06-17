import { useLoaderData, useFetcher, useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { authenticate } from "../shopify.server.js";
import { validateCoupon } from "../models/coupon.server.js";
import { getActivePlans } from "../models/plan.server.js";
import { getActiveSubscription } from "../models/subscription.server.js";
import { getUsageTotal } from "../models/usage.server.js";
import { subscribeToPlan } from "../services/subscribe.server.js";
import { reportUsage } from "../services/usage.service.server.js";
import { formatMoney } from "../index.js";
import { BILLING_CONFIG } from "../index.js";
import { PLANS } from "../config/billing.config.js";

export async function loader({ request, params }) {
  const { session } = await authenticate.admin(request);
  const { planId } = params;
  const [dbPlans, currentSub] = await Promise.all([
    getActivePlans(),
    getActiveSubscription(session.shop),
  ]);
  const configMap = Object.fromEntries(PLANS.map((p) => [p.id, p]));
  const dbPlan = dbPlans.find((p) => p.id === planId);
  if (!dbPlan) throw new Response("Plan not found", { status: 404 });

  const isCurrent = currentSub?.planId === planId;

  // Usage summary for current period
  let usedCents = 0;
  if (isCurrent && currentSub) {
    const periodStart = currentSub.currentPeriodStart ?? currentSub.createdAt;
    usedCents = await getUsageTotal(currentSub.id, periodStart);
  }

  const capCents = dbPlan.usageCap ?? 0;
  const usagePercent = capCents > 0 ? Math.min((usedCents / capCents) * 100, 100) : 0;
  const isNearCap = usagePercent >= 80;

  const activeDiscount = dbPlan.discounts?.[0] ?? null;
  const discountedPrice = activeDiscount && dbPlan.price > 0
    ? Math.round(dbPlan.price * (1 - activeDiscount.percentage / 100))
    : null;

  return {
    plan: {
      ...dbPlan,
      ...(configMap[planId] ?? {}),
      features: dbPlan.metadata?.features ?? [],
      billingNote: dbPlan.metadata?.billingNote ?? "",
      usageTerms: dbPlan.metadata?.usageTerms ?? "",
      priceFormatted: formatMoney(dbPlan.price, dbPlan.currency),
      capFormatted: formatMoney(capCents, dbPlan.currency),
      activeDiscount: activeDiscount ? {
        percentage: activeDiscount.percentage,
        type: activeDiscount.type,
        durationLimitInIntervals: activeDiscount.durationLimitInIntervals,
        discountedPriceFormatted: discountedPrice ? formatMoney(discountedPrice, dbPlan.currency) : null,
        expiresAt: activeDiscount.expiresAt?.toISOString() ?? null,
      } : null,
    },
    isCurrent,
    currentSubscriptionStatus: currentSub?.status ?? null,
    currentPeriodEnd: currentSub?.currentPeriodEnd?.toISOString() ?? null,
    usedCents,
    usedFormatted: formatMoney(usedCents, dbPlan.currency),
    capCents,
    usagePercent: Math.round(usagePercent),
    isNearCap,
    isTestMode: BILLING_CONFIG.testMode,
  };
}

export async function action({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "validateCoupon") {
    const code = formData.get("couponCode");
    try {
      const coupon = await validateCoupon(code, session.shop);
      return {
        coupon: {
          code: coupon.code,
          percentage: coupon.percentage,
          durationLimitInIntervals: coupon.durationLimitInIntervals,
        },
      };
    } catch (err) {
      return { couponError: err.message };
    }
  }

  if (intent === "testCharge") {
    const amountDollars = parseFloat(formData.get("amount") ?? "0");
    const description = formData.get("description") || "Test usage charge";
    if (!amountDollars || amountDollars <= 0) {
      return { chargeError: "Please enter a valid amount." };
    }
    const priceCents = Math.round(amountDollars * 100);
    try {
      await reportUsage({ admin, session, priceCents, description });
      return { chargeSuccess: true, amount: amountDollars };
    } catch (err) {
      return { chargeError: err.message };
    }
  }

  // Default: subscribe
  const planId = formData.get("planId");
  const couponCode = formData.get("couponCode") || undefined;
  try {
    const result = await subscribeToPlan({ admin, session, planId, couponCode });
    return { success: true, ...result };
  } catch (err) {
    console.error("[billing/hybrid] subscribe error:", err);
    return { success: false, error: err.message };
  }
}

export default function HybridPlanPage() {
  const {
    plan, isCurrent, usedFormatted, usagePercent, isNearCap, isTestMode,
    currentSubscriptionStatus, currentPeriodEnd,
  } = useLoaderData();
  const navigate = useNavigate();
  const fetcher = useFetcher();
  const couponFetcher = useFetcher();
  const isCancelled = currentSubscriptionStatus === "CANCELLED";
  const chargeFetcher = useFetcher();
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("Test usage charge");
  const [discountChoice, setDiscountChoice] = useState(
    plan.activeDiscount ? "plan_discount" : null
  );

  const hasPlanDiscount = !!plan.activeDiscount;
  const hasCoupon = !!appliedCoupon;
  const hasBoth = hasPlanDiscount && hasCoupon;
  const effectiveCouponCode = discountChoice === "coupon" && hasCoupon
    ? appliedCoupon.code : undefined;

  useEffect(() => {
    if (!couponFetcher.data) return;
    if (couponFetcher.data.coupon) {
      setAppliedCoupon(couponFetcher.data.coupon);
      setCouponError(null);
      setDiscountChoice("coupon");
    }
    if (couponFetcher.data.couponError) {
      setCouponError(couponFetcher.data.couponError);
      setAppliedCoupon(null);
    }
  }, [couponFetcher.data]);

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.free) { navigate("/app"); return; }
    if (fetcher.data.confirmationUrl) { window.open(fetcher.data.confirmationUrl, "_top"); return; }
    setLoading(false);
  }, [fetcher.data, navigate]);

  useEffect(() => {
    if (chargeFetcher.data?.chargeSuccess) {
      setAmount("");
      navigate(".", { replace: true });
    }
  }, [chargeFetcher.data, navigate]);

  function handleSubscribe() {
    setLoading(true);
    const fd = new FormData();
    fd.append("planId", plan.id);
    if (effectiveCouponCode) fd.append("couponCode", effectiveCouponCode);
    fetcher.submit(fd, { method: "POST" });
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponCode("");
    setCouponError(null);
    setDiscountChoice(hasPlanDiscount ? "plan_discount" : null);
  }

  function handleCoupon() {
    const fd = new FormData();
    fd.append("intent", "validateCoupon");
    fd.append("couponCode", couponCode);
    couponFetcher.submit(fd, { method: "POST" });
  }

  function handleTestCharge() {
    const fd = new FormData();
    fd.append("intent", "testCharge");
    fd.append("amount", amount);
    fd.append("description", description);
    chargeFetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-page
      heading={plan.name}
      back-action='{"url":"/app/billing","label":"All plans"}'
    >
      {fetcher.data?.error && (
        <s-banner tone="critical">{fetcher.data.error}</s-banner>
      )}

      <s-section>
        <s-grid gridTemplateColumns="1fr 1fr" gap="large">
          {/* Left: Plan info */}
          <s-grid-item>
            <s-box>
              <s-stack gap="base">
                <s-badge tone="neutral">Hybrid · Base + Usage</s-badge>

                <s-stack gap="none">
                  {plan.activeDiscount ? (
                    <s-stack direction="inline" gap="small-200" alignItems="baseline">
                      <s-text variant="heading2xl">{plan.activeDiscount.discountedPriceFormatted ?? plan.priceFormatted}</s-text>
                      <s-text tone="subdued" style={{ textDecoration: "line-through" }}>{plan.priceFormatted}</s-text>
                    </s-stack>
                  ) : (
                    <s-text variant="heading2xl">{plan.priceFormatted}</s-text>
                  )}
                  <s-text tone="subdued">per month base + metered usage on top</s-text>
                  {plan.activeDiscount && (
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                      <s-badge tone="success">{plan.activeDiscount.percentage}% off base fee</s-badge>
                      <s-text tone="subdued" variant="bodySm">
                        {plan.activeDiscount.type === "LIMITED" && plan.activeDiscount.durationLimitInIntervals
                          ? `for ${plan.activeDiscount.durationLimitInIntervals} billing cycle(s)`
                          : "applied forever"}
                      </s-text>
                    </s-stack>
                  )}
                </s-stack>

                <s-paragraph>{plan.description}</s-paragraph>

                {plan.trialDays > 0 && (
                  <s-banner tone="success">
                    <s-text variant="bodyMdMedium">{plan.trialDays}-day free trial</s-text> — no charge until trial ends.
                  </s-banner>
                )}

                <s-banner tone="info">
                  <s-stack gap="small-200">
                    <s-text><s-text variant="bodyMdMedium">How billing works</s-text></s-text>
                    <s-text>Base fee: <s-text variant="bodyMdMedium">{plan.priceFormatted}/month</s-text></s-text>
                    <s-text>Usage: {plan.usageTerms}</s-text>
                    <s-text>Usage cap: <s-text variant="bodyMdMedium">{plan.capFormatted}/month</s-text> maximum</s-text>
                  </s-stack>
                </s-banner>

                <s-divider />
                <s-heading>What's included</s-heading>
                <s-stack gap="small-200">
                  {plan.features.map((f, i) => (
                    <s-stack key={i} direction="inline" gap="small-200" alignItems="center">
                      <s-icon
                        source={f.included ? "CheckCircleIcon" : "XCircleIcon"}
                        tone={f.included ? "success" : "subdued"}
                      />
                      <s-text tone={f.included ? undefined : "subdued"}>{f.label}</s-text>
                    </s-stack>
                  ))}
                </s-stack>
              </s-stack>
            </s-box>
          </s-grid-item>

          {/* Right: Subscribe + Usage + Test charge */}
          <s-grid-item>
            <s-stack gap="base">
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="base">
                  <s-heading>Subscribe to {plan.name}</s-heading>
                  <s-text tone="subdued">{plan.billingNote}</s-text>

                  {/* Coupon */}
                  {/* Plan discount notice */}
                  {hasPlanDiscount && !hasCoupon && (
                    <s-banner tone="success">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-badge tone="success">{plan.activeDiscount.percentage}% off</s-badge>
                        <s-text>Plan discount applied on base fee</s-text>
                      </s-stack>
                    </s-banner>
                  )}

                  {/* Discount choice when both exist */}
                  {hasBoth && (
                    <s-box border="base" borderRadius="base" padding="base">
                      <s-stack gap="small">
                        <s-text variant="headingSm">Choose a discount</s-text>
                        <s-stack direction="inline" gap="small" alignItems="center" onClick={() => setDiscountChoice("plan_discount")}>
                          <s-checkbox checked={discountChoice === "plan_discount"} label="" onChange={() => setDiscountChoice("plan_discount")} />
                          <s-stack gap="none">
                            <s-badge tone="success">{plan.activeDiscount.percentage}% off — Plan discount (base fee)</s-badge>
                            <s-text tone="subdued" variant="bodySm">{plan.activeDiscount.type === "LIMITED" ? `${plan.activeDiscount.durationLimitInIntervals} cycles` : "Forever"}</s-text>
                          </s-stack>
                        </s-stack>
                        <s-divider />
                        <s-stack direction="inline" gap="small" alignItems="center" onClick={() => setDiscountChoice("coupon")}>
                          <s-checkbox checked={discountChoice === "coupon"} label="" onChange={() => setDiscountChoice("coupon")} />
                          <s-stack gap="none">
                            <s-badge tone="info">{appliedCoupon.percentage}% off — Coupon: {appliedCoupon.code}</s-badge>
                            <s-text tone="subdued" variant="bodySm">{appliedCoupon.durationLimitInIntervals ? `${appliedCoupon.durationLimitInIntervals} cycles` : "Forever"}</s-text>
                          </s-stack>
                        </s-stack>
                      </s-stack>
                    </s-box>
                  )}

                  {/* Coupon input */}
                  <s-stack gap="small">
                    {!appliedCoupon ? (
                      <s-stack direction="inline" gap="small" alignItems="end">
                        <s-text-field
                          label="Coupon code (optional)"
                          value={couponCode}
                          onInput={(e) => setCouponCode(e.target.value.toUpperCase())}
                          placeholder="e.g. LAUNCH20"
                          autoComplete="off"
                          error={couponError ?? undefined}
                        />
                        <s-button onClick={handleCoupon} loading={couponFetcher.state === "submitting"} disabled={!couponCode.trim()}>
                          Apply
                        </s-button>
                      </s-stack>
                    ) : (
                      <s-stack direction="inline" gap="small" alignItems="center">
                        <s-badge tone="info">Coupon: {appliedCoupon.code} — {appliedCoupon.percentage}% off</s-badge>
                        <s-button variant="secondary" size="slim" tone="critical" onClick={handleRemoveCoupon}>
                          Remove coupon
                        </s-button>
                      </s-stack>
                    )}
                    {couponError && <s-banner tone="critical">{couponError}</s-banner>}
                  </s-stack>

                  {isCurrent ? (
                    <>
                      <s-button disabled variant="secondary">Current plan</s-button>
                      {!isCancelled && (
                        <s-button
                          variant="secondary"
                          tone="critical"
                          onClick={() => navigate("/app/billing/cancel")}
                        >
                          Cancel subscription
                        </s-button>
                      )}
                      {isCancelled && currentPeriodEnd && (
                        <s-banner tone="warning">
                          Cancelled — access until{" "}
                          {new Date(currentPeriodEnd).toLocaleDateString()}
                        </s-banner>
                      )}

                      {/* Usage summary */}
                      <s-divider />
                      <s-heading>Current period usage</s-heading>

                      {isNearCap && (
                        <s-banner tone="warning">
                          You've used <s-text variant="bodyMdMedium">{usagePercent}%</s-text> of your monthly usage cap. Consider upgrading your cap to avoid interruptions.
                        </s-banner>
                      )}

                      <s-stack gap="small-200">
                        <s-stack direction="inline" gap="base" justifyContent="space-between">
                          <s-text>Used this period</s-text>
                          <s-text><s-text variant="bodyMdMedium">{usedFormatted}</s-text></s-text>
                        </s-stack>
                        <s-stack direction="inline" gap="base" justifyContent="space-between">
                          <s-text>Usage cap</s-text>
                          <s-text><s-text variant="bodyMdMedium">{plan.capFormatted}</s-text></s-text>
                        </s-stack>
                        <s-stack direction="inline" gap="base" justifyContent="space-between">
                          <s-text tone="subdued">Usage</s-text>
                          <s-text tone={isNearCap ? "caution" : "subdued"}>{usagePercent}%</s-text>
                        </s-stack>
                      </s-stack>
                    </>
                  ) : (
                    <>
                      <s-button
                        variant="primary"
                        loading={loading}
                        onClick={handleSubscribe}
                      >
                        {plan.trialDays > 0 ? `Start ${plan.trialDays}-day trial` : "Subscribe now"}
                      </s-button>
                      <s-text tone="subdued" variant="bodySm">
                        Shopify will ask you to approve both the base fee and usage cap of {plan.capFormatted}/month.
                      </s-text>
                    </>
                  )}
                </s-stack>
              </s-box>

              {/* Test charge panel */}
              {isCurrent && isTestMode && (
                <s-box border="base" borderRadius="large" padding="base">
                  <s-stack gap="base">
                    <s-stack direction="inline" gap="small" alignItems="center">
                      <s-heading>Add test usage charge</s-heading>
                      <s-badge tone="warning">Test mode</s-badge>
                    </s-stack>
                    <s-text tone="subdued" variant="bodySm">
                      Simulate a usage charge to test billing integration. Only visible in test mode.
                    </s-text>

                    {chargeFetcher.data?.chargeError && (
                      <s-banner tone="critical">{chargeFetcher.data.chargeError}</s-banner>
                    )}
                    {chargeFetcher.data?.chargeSuccess && (
                      <s-banner tone="success">
                        Test charge of ${chargeFetcher.data.amount} added successfully.
                      </s-banner>
                    )}

                    <s-text-field
                      label="Amount (USD)"
                      type="number"
                      value={amount}
                      onInput={(e) => setAmount(e.target.value)}
                      placeholder="e.g. 5.00"
                      min="0.01"
                      step="0.01"
                    />
                    <s-text-field
                      label="Description"
                      value={description}
                      onInput={(e) => setDescription(e.target.value)}
                      placeholder="e.g. 1000 orders processed"
                    />
                    <s-button
                      onClick={handleTestCharge}
                      loading={chargeFetcher.state === "submitting"}
                      disabled={!amount || parseFloat(amount) <= 0}
                    >
                      Add test charge
                    </s-button>
                  </s-stack>
                </s-box>
              )}
            </s-stack>
          </s-grid-item>
        </s-grid>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return (
    <s-page heading="Something went wrong">
      <s-section>
        <s-banner tone="critical">
          Failed to load this plan. Please go back and try again.
        </s-banner>
      </s-section>
    </s-page>
  );
}