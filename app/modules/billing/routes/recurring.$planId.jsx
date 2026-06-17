import { useLoaderData, useFetcher, useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { authenticate } from "../shopify.server.js";
import { validateCoupon } from "../models/coupon.server.js";
import { getActiveDiscount } from "../models/discount.server.js";
import { getActivePlans } from "../models/plan.server.js";
import { getActiveSubscription, dismissSubscriptionNotice } from "../models/subscription.server.js";
import { subscribeToPlan } from "../services/subscribe.server.js";
import { formatMoney } from "../index.js";
import { PLANS, getPlanConfig } from "../config/billing.config.js";
import { BILLING_ROUTES } from "../config/routes.config.js";
import { BillingNotices } from "../components/BillingNotices.jsx";

export async function loader({ request, params }) {
  const { session } = await authenticate.admin(request);
  const { planId } = params;

  const [dbPlans, currentSub, planDiscount] = await Promise.all([
    getActivePlans(),
    getActiveSubscription(session.shop),
    getActiveDiscount(planId),
  ]);

  const configMap = Object.fromEntries(PLANS.map((p) => [p.id, p]));
  const dbPlan = dbPlans.find((p) => p.id === planId);
  if (!dbPlan) throw new Response("Plan not found", { status: 404 });

  const planConfig = getPlanConfig(planId) ?? {};
  const isAnnual = dbPlan.interval === "ANNUAL";

  const discountedPrice = planDiscount
    ? Math.round(dbPlan.price * (1 - planDiscount.percentage / 100))
    : null;

  return {
    plan: {
      ...dbPlan,
      ...planConfig,
      features: planConfig.features ?? dbPlan.metadata?.features ?? [],
      description: planConfig.description ?? dbPlan.metadata?.description ?? "",
      billingNote: planConfig.billingNote ?? dbPlan.metadata?.billingNote ?? "",
      priceFormatted: formatMoney(dbPlan.price, dbPlan.currency),
      isAnnual,
      planDiscount: planDiscount ? {
        percentage: planDiscount.percentage,
        type: planDiscount.type,
        durationLimitInIntervals: planDiscount.durationLimitInIntervals,
        expiresAt: planDiscount.expiresAt?.toISOString() ?? null,
        discountedPrice,
        discountedPriceFormatted: formatMoney(discountedPrice, dbPlan.currency),
      } : null,
    },
    isCurrent: currentSub?.planId === planId,
    currentPlanId: currentSub?.planId ?? null,
    currentSubscriptionStatus: currentSub?.status ?? null,
    currentPeriodEnd: currentSub?.currentPeriodEnd?.toISOString() ?? null,
    notices: currentSub?.planId === planId ? (currentSub?.metadata?.notices ?? []) : [],
  };
}

export async function action({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "dismissNotice") {
    const currentSub = await getActiveSubscription(session.shop);
    if (!currentSub) return { error: "No subscription found." };
    await dismissSubscriptionNotice(currentSub.id, formData.get("noticeId"));
    return { success: true };
  }

  if (intent === "validateCoupon") {
    try {
      const coupon = await validateCoupon(formData.get("couponCode"), session.shop);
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

  const planId = formData.get("planId");
  const couponCode = formData.get("couponCode") || undefined;
  try {
    const result = await subscribeToPlan({ admin, session, planId, couponCode });
    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export default function RecurringPlanPage() {
  const { plan, isCurrent, currentPlanId, currentSubscriptionStatus, currentPeriodEnd, notices } = useLoaderData();
  const navigate = useNavigate();
  const fetcher = useFetcher();
  const couponFetcher = useFetcher();

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [loading, setLoading] = useState(false);

  const couponError = couponFetcher.data?.couponError ?? null;
  const isCancelled = currentSubscriptionStatus === "CANCELLED";
  const isDowngrade = currentPlanId && plan.price < (plan.price ?? 0);

  // couponFetcher success → set applied coupon
  useEffect(() => {
    if (couponFetcher.data?.coupon) {
      setAppliedCoupon(couponFetcher.data.coupon);
      setCouponInput("");
    }
  }, [couponFetcher.data]);

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.free) { navigate("/app"); return; }
    if (fetcher.data.confirmationUrl) { window.open(fetcher.data.confirmationUrl, "_top"); return; }
    setLoading(false);
  }, [fetcher.data, navigate]);

  function handleApplyCoupon() {
    const fd = new FormData();
    fd.append("intent", "validateCoupon");
    fd.append("couponCode", couponInput);
    couponFetcher.submit(fd, { method: "POST" });
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
  }

  function handleSubscribe() {
    setLoading(true);
    const fd = new FormData();
    fd.append("planId", plan.id);
    if (appliedCoupon) fd.append("couponCode", appliedCoupon.code);
    fetcher.submit(fd, { method: "POST" });
  }

  // Effective discount — coupon takes priority over plan discount
  const effectiveDiscount = appliedCoupon ?? null;
  const effectivePrice = appliedCoupon
    ? Math.round(plan.price * (1 - appliedCoupon.percentage / 100))
    : plan.planDiscount?.discountedPrice ?? null;
  const effectivePriceFormatted = effectivePrice
    ? formatMoney(effectivePrice, plan.currency)
    : null;

  const intervalLabel = plan.isAnnual ? "per year · billed annually" : "per month · billed monthly";
  const ctaLabel = plan.trialDays > 0
    ? `Start ${plan.trialDays}-day free trial`
    : plan.isAnnual ? "Subscribe annually" : "Subscribe monthly";

  return (
    <s-page heading={plan.name} back-action={JSON.stringify({ url: BILLING_ROUTES.PRICING, label: "All plans" })}>
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}

      {notices?.length > 0 && (
        <s-box padding="none none base none">
          <BillingNotices notices={notices} />
        </s-box>
      )}

      <s-section>
        <s-grid gridTemplateColumns="1fr 1fr" gap="large">

          {/* Left: Plan info */}
          <s-grid-item>
            <s-box>
              <s-stack gap="base">
                <s-stack direction="inline" gap="small">
                  <s-badge tone="neutral">{plan.isAnnual ? "Annual" : "Monthly"}</s-badge>
                  {plan.recommended && <s-badge tone="info">Most popular</s-badge>}
                  {plan.isAnnual && <s-badge tone="success">Best value</s-badge>}
                </s-stack>

                {/* Price with discount */}
                <s-stack gap="none">
                  {effectivePriceFormatted ? (
                    <s-stack direction="inline" gap="small-200" alignItems="baseline">
                      <s-text variant="heading2xl">{effectivePriceFormatted}</s-text>
                      <s-text tone="subdued" style={{ textDecoration: "line-through" }}>
                        {plan.priceFormatted}
                      </s-text>
                    </s-stack>
                  ) : (
                    <s-text variant="heading2xl">{plan.priceFormatted}</s-text>
                  )}
                  <s-text tone="subdued">{intervalLabel}</s-text>
                </s-stack>

                <s-paragraph>{plan.description}</s-paragraph>

                {plan.trialDays > 0 && (
                  <s-banner tone="success">
                    <strong>{plan.trialDays}-day free trial</strong> — no charge until trial ends.
                  </s-banner>
                )}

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

          {/* Right: Subscribe form */}
          <s-grid-item>
            <s-box border="base" borderRadius="large" padding="base">
              <s-stack gap="base">
                <s-heading>Subscribe to {plan.name}</s-heading>
                <s-text tone="subdued">{plan.billingNote}</s-text>

                {/* Plan-level discount notice */}
                {plan.planDiscount && !appliedCoupon && (
                  <s-banner tone="success">
                    <strong>{plan.planDiscount.percentage}% discount</strong> automatically applied
                    {plan.planDiscount.type === "LIMITED"
                      ? ` for ${plan.planDiscount.durationLimitInIntervals} billing cycle(s)`
                      : " — forever"}
                    {plan.planDiscount.expiresAt
                      ? ` · expires ${new Date(plan.planDiscount.expiresAt).toLocaleDateString()}`
                      : ""}
                  </s-banner>
                )}

                {/* Coupon section */}
                <s-stack gap="small">
                  {!appliedCoupon ? (
                    <>
                      <s-stack direction="inline" gap="small" alignItems="end">
                        <s-text-field
                          label="Have a coupon code?"
                          value={couponInput}
                          onInput={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="e.g. LAUNCH20"
                          autoComplete="off"
                          error={couponError ?? undefined}
                        />
                        <s-button
                          onClick={handleApplyCoupon}
                          loading={couponFetcher.state === "submitting"}
                          disabled={!couponInput.trim()}
                        >
                          Apply
                        </s-button>
                      </s-stack>
                      {/* Warn user if plan discount exists and they're about to override */}
                      {plan.planDiscount && couponInput.trim() && (
                        <s-banner tone="warning">
                          Applying a coupon will override the automatic {plan.planDiscount.percentage}% plan discount.
                        </s-banner>
                      )}
                    </>
                  ) : (
                    <s-box background="bg-surface-success" borderRadius="base" padding="base">
                      <s-stack direction="inline" justifyContent="space-between" alignItems="center">
                        <s-stack gap="none">
                          <s-text variant="bodyMdMedium" tone="success">
                            Coupon {appliedCoupon.code} applied — {appliedCoupon.percentage}% off
                          </s-text>
                          <s-text tone="subdued" variant="bodySm">
                            {appliedCoupon.durationLimitInIntervals
                              ? `for ${appliedCoupon.durationLimitInIntervals} billing cycle(s)`
                              : "applies for the life of this subscription"}
                          </s-text>
                          {plan.planDiscount && (
                            <s-text tone="subdued" variant="bodySm">
                              Overrides automatic {plan.planDiscount.percentage}% plan discount
                            </s-text>
                          )}
                        </s-stack>
                        <s-button variant="secondary" tone="critical" onClick={handleRemoveCoupon}>
                          Remove
                        </s-button>
                      </s-stack>
                    </s-box>
                  )}
                </s-stack>

                {/* CTA */}
                {isCurrent ? (
                  <s-stack gap="small">
                    <s-button disabled variant="secondary">Current plan</s-button>
                    {/* Cancel — cancelled subscription এ দেখাবে না */}
                    {!isCancelled && (
                      <s-button
                        variant="secondary"
                        tone="critical"
                        href={BILLING_ROUTES.CANCEL}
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
                  </s-stack>
                ) : (
                  <s-button variant="primary" loading={loading} onClick={handleSubscribe}>
                    {ctaLabel}
                  </s-button>
                )}

                <s-text tone="subdued" variant="bodySm">
                  You'll be redirected to Shopify to confirm.
                  {!isCurrent && " You can cancel anytime."}
                </s-text>
              </s-stack>
            </s-box>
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
        <s-banner tone="critical">Failed to load this plan. Please go back and try again.</s-banner>
      </s-section>
    </s-page>
  );
}
