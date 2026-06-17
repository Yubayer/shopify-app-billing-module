import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server.js";
import { getLatestCouponRedemption } from "../models/coupon.server.js";
import { getActivePlans } from "../models/plan.server.js";
import { getActiveSubscriptionWithDetails } from "../models/subscription.server.js";
import { formatMoney, formatMoneyNoDecimals, rewritePlanCapMentions } from "../index.js";
import { PLANS, PLAN_TYPE } from "../config/billing.config.js";
import { BILLING_ROUTES, getPlanDetailPath } from "../config/routes.config.js";

export async function loader({ request }) {
    const { session } = await authenticate.admin(request);

    const [dbPlans, currentSubscription] = await Promise.all([
        getActivePlans(),
        getActiveSubscriptionWithDetails(session.shop),   // Bug #3 fix: no direct db import
    ]);

    const configMap = Object.fromEntries(PLANS.map((p) => [p.id, p]));

    const plans = dbPlans.map((dbPlan) => {
        const activeDiscount = dbPlan.discounts?.[0] ?? null;
        const basePrice = dbPlan.price;
        const discountedPrice = activeDiscount
            ? Math.round(basePrice * (1 - activeDiscount.percentage / 100))
            : null;
        // For the merchant's OWN current plan, show their actual effective
        // cap (already correctly resolved by getActiveSubscriptionWithDetails)
        // instead of the plan's shared default — an admin cap override only
        // applies to this one merchant, not the plan template everyone sees.
        const isThisCurrentPlan = currentSubscription?.plan?.id === dbPlan.id;
        const effectiveCapCents = isThisCurrentPlan ? currentSubscription?.usage?.cap : null;
        const capFormatted = isThisCurrentPlan
            ? currentSubscription.plan.capFormatted
            : (dbPlan.usageCap ? formatMoney(dbPlan.usageCap, dbPlan.currency) : null);
        // The plan's marketing copy (description/billingNote/usageTerms/
        // features) is static prose written once in seed data — it can't
        // auto-update when one merchant gets a cap override. Rewrite every
        // literal mention of the plan's default cap to this merchant's
        // actual cap so the card shows one consistent number, not two.
        const hasCustomCap = isThisCurrentPlan
            && dbPlan.usageCap != null
            && effectiveCapCents != null
            && effectiveCapCents !== dbPlan.usageCap;
        const planDefaultCapText = formatMoneyNoDecimals(dbPlan.usageCap ?? 0, dbPlan.currency);
        const effectiveCapText = hasCustomCap
            ? formatMoneyNoDecimals(effectiveCapCents, dbPlan.currency)
            : planDefaultCapText;

        const rawPlan = {
            ...dbPlan,
            discounts: undefined,
            ...(configMap[dbPlan.id] ?? {}),
            type: dbPlan.metadata?.type ?? PLAN_TYPE.RECURRING,
            features: configMap[dbPlan.id]?.features ?? dbPlan.metadata?.features ?? [],
            description: configMap[dbPlan.id]?.description ?? dbPlan.metadata?.description ?? "",
            billingNote: configMap[dbPlan.id]?.billingNote ?? dbPlan.metadata?.billingNote ?? "",
            usageTerms: configMap[dbPlan.id]?.usageTerms ?? dbPlan.metadata?.usageTerms ?? null,
            recommended: configMap[dbPlan.id]?.recommended ?? false,
            isFree: dbPlan.price === 0 && !dbPlan.usageCapped,
            priceFormatted: formatMoney(dbPlan.price, dbPlan.currency),
        };

        return {
            ...(hasCustomCap ? rewritePlanCapMentions(rawPlan, planDefaultCapText, effectiveCapText) : rawPlan),
            capFormatted,
            activeDiscount: activeDiscount ? {
                percentage: activeDiscount.percentage,
                type: activeDiscount.type,
                durationLimitInIntervals: activeDiscount.durationLimitInIntervals,
                discountedPrice,
                discountedPriceFormatted: formatMoney(discountedPrice, dbPlan.currency),
                expiresAt: activeDiscount.expiresAt?.toISOString() ?? null,
            } : null,
        };
    });

    const currentPlanId =
        currentSubscription?.plan?.id ??
        (plans.find((p) => p.type === PLAN_TYPE.FREE)?.id ?? null);

    const currentPrice = plans.find((p) => p.id === currentPlanId)?.price ?? 0;

    // Bug #3 fix: use billing module — getLatestCouponRedemption
    // But currentSubscription already has the coupon from getActiveSubscriptionWithDetails,
    // so we only need the "latest" for the page banner (for shops with no active sub)
    const latestCoupon = currentSubscription?.coupon
        ?? (await getLatestCouponRedemption(session.shop).then((r) =>
            r ? { code: r.coupon.code, percentage: r.coupon.percentage } : null
        ));

    return {
        plans,
        currentPlanId,
        currentPrice,
        currentSubscription, // Bug #4 fix: pass full subscription with coupon/discount to UI
        couponRedemption: latestCoupon,
    };
}

function PlanCard({ plan, isCurrent, currentPrice, currentSubscription }) {
    const detailPath = getPlanDetailPath(plan.type, plan.id);

    const isDowngrade = currentPrice > 0 && plan.price > 0 && plan.price < currentPrice;
    const isUpgrade = currentPrice > 0 && plan.price > currentPrice;

    const typeLabel = {
        [PLAN_TYPE.FREE]: "Free",
        [PLAN_TYPE.RECURRING]: plan.interval === "ANNUAL" ? "Annual" : "Monthly",
        [PLAN_TYPE.ONE_TIME]: "One-time",
        [PLAN_TYPE.USAGE]: "Usage",
        [PLAN_TYPE.HYBRID]: "Hybrid",
    }[plan.type] ?? plan.type;

    const ctaLabel = isCurrent
        ? "Current plan"
        : isDowngrade ? "Downgrade"
            : isUpgrade ? "Upgrade"
                : { [PLAN_TYPE.ONE_TIME]: "View & purchase", [PLAN_TYPE.USAGE]: "View & activate" }[plan.type]
                ?? "View & subscribe";

    const d = plan.activeDiscount;

    // Bug #4 fix: show coupon/discount on current plan card
    const activeCoupon = isCurrent ? currentSubscription?.coupon : null;
    const activeDiscount = isCurrent ? currentSubscription?.plan?.activeDiscount : d;

    return (
        <s-grid-item>
            <s-box
                border="base"
                borderStyle={isCurrent ? "dashed" : "solid"}
                background={isCurrent ? "subdued" : "solid"}
                borderRadius="large"
                padding="base"
            >
                <s-stack gap="small">
                    {/* Badges */}
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                        {isCurrent && <s-badge tone="success">✓ Current plan</s-badge>}
                        {plan.recommended && !isCurrent && <s-badge tone="info">Most popular</s-badge>}
                        {isDowngrade && !isCurrent && <s-badge tone="warning">Downgrade</s-badge>}
                        {(activeDiscount || activeCoupon) && (
                            <s-badge tone="success">
                                {activeCoupon
                                    ? `${activeCoupon.percentage}% off (coupon)`
                                    : `${activeDiscount.percentage}% off`}
                            </s-badge>
                        )}
                        <s-badge tone="neutral">{typeLabel}</s-badge>
                    </s-stack>

                    {/* Name */}
                    <s-heading>{plan.name}</s-heading>

                    {/* Price */}
                    <s-stack gap="none">
                        {plan.type === PLAN_TYPE.USAGE ? (
                            <>
                                <s-text variant="headingXl">$0</s-text>
                                <s-text tone="subdued">metered · cap {plan.capFormatted}/mo</s-text>
                            </>
                        ) : plan.type === PLAN_TYPE.FREE ? (
                            <s-text variant="headingXl">Free</s-text>
                        ) : (
                            <>
                                {d ? (
                                    <s-stack direction="inline" gap="small-200" alignItems="baseline">
                                        <s-text variant="headingXl">{d.discountedPriceFormatted}</s-text>
                                        <s-text tone="subdued" style={{ textDecoration: "line-through" }}>
                                            {plan.priceFormatted}
                                        </s-text>
                                    </s-stack>
                                ) : (
                                    <s-text variant="headingXl">{plan.priceFormatted}</s-text>
                                )}
                                <s-text tone="subdued">
                                    {plan.type === PLAN_TYPE.ONE_TIME
                                        ? "one-time payment"
                                        : plan.type === PLAN_TYPE.HYBRID
                                            ? "/mo base + metered usage"
                                            : plan.interval === "ANNUAL"
                                                ? "per year (billed annually)"
                                                : "per month"}
                                </s-text>
                            </>
                        )}
                    </s-stack>

                    {/* Discount details (plan-level) */}
                    {d && (
                        <s-text tone="subdued" variant="bodySm">
                            {d.percentage}% discount
                            {d.type === "LIMITED" && d.durationLimitInIntervals
                                ? ` for ${d.durationLimitInIntervals} billing cycle(s)`
                                : " — forever"}
                            {d.expiresAt ? ` · expires ${new Date(d.expiresAt).toLocaleDateString()}` : ""}
                        </s-text>
                    )}

                    {/* Bug #4 fix: coupon status on current plan card */}
                    {isCurrent && activeCoupon && (
                        <s-box background="bg-surface-success" borderRadius="base" padding="tight">
                            <s-stack gap="none">
                                <s-text variant="bodySmMedium" tone="success">
                                    Coupon applied: {activeCoupon.code}
                                </s-text>
                                <s-text tone="subdued" variant="bodySm">
                                    {activeCoupon.percentage}% off
                                    {activeCoupon.durationLimitInIntervals
                                        ? ` for ${activeCoupon.durationLimitInIntervals} billing cycle(s)`
                                        : " — forever"}
                                    {activeCoupon.expiresAt
                                        ? ` · expires ${new Date(activeCoupon.expiresAt).toLocaleDateString()}`
                                        : ""}
                                </s-text>
                            </s-stack>
                        </s-box>
                    )}

                    {/* Description */}
                    <s-paragraph>{plan.description}</s-paragraph>
                    {plan.billingNote && (
                        <s-text tone="subdued" variant="bodySm">{plan.billingNote}</s-text>
                    )}

                    <s-divider />

                    {/* Features */}
                    <s-stack gap="small-200">
                        {plan.features.slice(0, 3).map((f, i) => (
                            <s-stack key={i} direction="inline" gap="small-200" alignItems="center">
                                <s-icon
                                    source={f.included ? "CheckCircleIcon" : "XCircleIcon"}
                                    tone={f.included ? "success" : "subdued"}
                                />
                                <s-text tone={f.included ? undefined : "subdued"}>{f.label}</s-text>
                            </s-stack>
                        ))}
                        {plan.features.length > 3 && (
                            <s-text tone="subdued" variant="bodySm">
                                +{plan.features.length - 3} more features
                            </s-text>
                        )}
                    </s-stack>

                    {/* CTA */}
                    {isCurrent ? (
                        <s-stack gap="small">
                            <s-button disabled variant="secondary">Current plan</s-button>
                            {plan.type !== "one_time" && (
                                <s-button
                                    variant="secondary"
                                    tone="critical"
                                    href={BILLING_ROUTES.CANCEL}
                                >
                                    Cancel subscription
                                </s-button>
                            )}
                        </s-stack>
                    ) : plan.type === PLAN_TYPE.FREE ? (
                        <s-button disabled variant="secondary">Free plan</s-button>
                    ) : (
                        <s-button
                            variant={plan.recommended ? "primary" : "secondary"}
                            tone={isDowngrade ? "critical" : undefined}
                            href={detailPath}
                        >
                            {ctaLabel}
                        </s-button>
                    )}
                </s-stack>
            </s-box>
        </s-grid-item>
    );
}

export default function BillingPage() {
    const { plans, currentPlanId, currentPrice, currentSubscription, couponRedemption } = useLoaderData();

    const recurringMonthly = plans.filter((p) => p.type === PLAN_TYPE.RECURRING && p.interval === "EVERY_30_DAYS");
    const recurringAnnual = plans.filter((p) => p.type === PLAN_TYPE.RECURRING && p.interval === "ANNUAL");
    const grouped = {};
    for (const t of [PLAN_TYPE.FREE, PLAN_TYPE.ONE_TIME, PLAN_TYPE.USAGE, PLAN_TYPE.HYBRID]) {
        grouped[t] = plans.filter((p) => p.type === t);
    }

    return (
        <s-page heading="Choose your plan">

            {/* Coupon notice */}
            {currentSubscription?.coupon ? (
                // Active subscription এ coupon apply আছে
                <s-banner tone="success">
                    Coupon <strong>{currentSubscription.coupon.code}</strong> is active —{" "}
                    {currentSubscription.coupon.percentage}% off your current subscription
                    {currentSubscription.coupon.durationLimitInIntervals
                        ? ` for ${currentSubscription.coupon.durationLimitInIntervals} more billing cycle(s)`
                        : " (applies for the life of this subscription)"}
                </s-banner>
            ) : couponRedemption ? (
                // Subscribe করা হয়নি, coupon pending
                <s-banner tone="success">
                    Coupon <strong>{couponRedemption.code}</strong> will give you{" "}
                    {couponRedemption.percentage}% off when you subscribe below.
                </s-banner>
            ) : null}

            {/* Free */}
            {grouped[PLAN_TYPE.FREE]?.length > 0 && (
                <s-section>
                    <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                        {grouped[PLAN_TYPE.FREE].map((plan) => (
                            <PlanCard key={plan.id} plan={plan}
                                isCurrent={plan.id === currentPlanId}
                                currentPrice={currentPrice}
                                currentSubscription={currentSubscription} />
                        ))}
                    </s-grid>
                </s-section>
            )}

            {/* Recurring */}
            {(recurringMonthly.length > 0 || recurringAnnual.length > 0) && (
                <s-section heading="Subscription plans">
                    <s-paragraph>Fixed fee with optional free trial.</s-paragraph>
                    {recurringMonthly.length > 0 && (
                        <s-stack gap="small">
                            <s-text variant="headingSm">Monthly</s-text>
                            <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                                {recurringMonthly.map((plan) => (
                                    <PlanCard key={plan.id} plan={plan}
                                        isCurrent={plan.id === currentPlanId}
                                        currentPrice={currentPrice}
                                        currentSubscription={currentSubscription} />
                                ))}
                            </s-grid>
                        </s-stack>
                    )}
                    {recurringAnnual.length > 0 && (
                        <s-stack gap="small">
                            <s-stack direction="inline" gap="small" alignItems="center">
                                <s-text variant="headingSm">Annual</s-text>
                                <s-badge tone="success">Save up to 20%</s-badge>
                            </s-stack>
                            <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                                {recurringAnnual.map((plan) => (
                                    <PlanCard key={plan.id} plan={plan}
                                        isCurrent={plan.id === currentPlanId}
                                        currentPrice={currentPrice}
                                        currentSubscription={currentSubscription} />
                                ))}
                            </s-grid>
                        </s-stack>
                    )}
                </s-section>
            )}

            {/* One-time */}
            {grouped[PLAN_TYPE.ONE_TIME]?.length > 0 && (
                <s-section heading="One-time purchase">
                    <s-paragraph>Single payment. No recurring charges.</s-paragraph>
                    <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                        {grouped[PLAN_TYPE.ONE_TIME].map((plan) => (
                            <PlanCard key={plan.id} plan={plan}
                                isCurrent={plan.id === currentPlanId}
                                currentPrice={currentPrice}
                                currentSubscription={currentSubscription} />
                        ))}
                    </s-grid>
                </s-section>
            )}

            {/* Usage */}
            {grouped[PLAN_TYPE.USAGE]?.length > 0 && (
                <s-section heading="Usage-based">
                    <s-paragraph>Pay only for what you use, capped monthly.</s-paragraph>
                    <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                        {grouped[PLAN_TYPE.USAGE].map((plan) => (
                            <PlanCard key={plan.id} plan={plan}
                                isCurrent={plan.id === currentPlanId}
                                currentPrice={currentPrice}
                                currentSubscription={currentSubscription} />
                        ))}
                    </s-grid>
                </s-section>
            )}

            {/* Hybrid */}
            {grouped[PLAN_TYPE.HYBRID]?.length > 0 && (
                <s-section heading="Hybrid (Base + Usage)">
                    <s-paragraph>Low base fee plus metered usage.</s-paragraph>
                    <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
                        {grouped[PLAN_TYPE.HYBRID].map((plan) => (
                            <PlanCard key={plan.id} plan={plan}
                                isCurrent={plan.id === currentPlanId}
                                currentPrice={currentPrice}
                                currentSubscription={currentSubscription} />
                        ))}
                    </s-grid>
                </s-section>
            )}
        </s-page>
    );
}

export function ErrorBoundary() {
    return (
        <s-page heading="Something went wrong">
            <s-section>
                <s-banner tone="critical">
                    Failed to load billing plans. Please refresh the page.
                </s-banner>
            </s-section>
        </s-page>
    );
}
