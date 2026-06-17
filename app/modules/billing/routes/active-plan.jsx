import { useLoaderData, useNavigate } from "react-router";
import { authenticate } from "../shopify.server.js";
import { getActiveSubscriptionWithDetails } from "../models/subscription.server.js";
import { PLAN_TYPE } from "../config/billing.config.js";

export async function loader({ request }) {
    const { session } = await authenticate.admin(request);
    const subscription = await getActiveSubscriptionWithDetails(session.shop);
    return { subscription };
}

// plan type → route path mapping
// PLAN_TYPE constant গুলো underscore দিয়ে কিন্তু route এ hyphen
function getPlanDetailPath(planType, planId) {
    const typeToRoute = {
        free: null,
        recurring: "recurring",
        one_time: "one-time",
        usage: "usage",
        hybrid: "hybrid",
    };
    const route = typeToRoute[planType];
    if (!route) return null;
    return `/app/plan-and-pricing/${route}/${planId}`;
}

function StatusBadge({ status }) {
    const tone = {
        ACTIVE: "success", TRIAL: "info", FROZEN: "warning",
        PAUSED: "warning", CANCELLED: "critical", EXPIRED: "critical",
    }[status] ?? "neutral";
    return <s-badge tone={tone}>{status}</s-badge>;
}

export default function Home() {
    const { subscription } = useLoaderData();
    const navigate = useNavigate();

    if (!subscription) {
        return (
            <s-page heading="Home">
                <s-section>
                    <s-stack gap="base" alignItems="center">
                        <s-heading>No active subscription</s-heading>
                        <s-paragraph>
                            You're on the free plan. Upgrade anytime to unlock more features.
                        </s-paragraph>
                        <s-button variant="primary" onClick={() => navigate("/app/plan-and-pricing")}>
                            View plans
                        </s-button>
                    </s-stack>
                </s-section>
            </s-page>
        );
    }

    const plan = subscription.plan;
    const isTrial = subscription.status === "TRIAL";
    const isCancelled = subscription.status === "CANCELLED";
    const intervalLabel = subscription.interval === "ANNUAL" ? "Annual" : "Monthly";

    return (
        <s-page heading="Home">
            <s-section heading="Your plan">
                <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">

                    {/* Plan info card */}
                    <s-grid-item>
                        <s-box border="base" borderRadius="large" padding="base">
                            <s-stack gap="small">
                                <s-stack direction="inline" gap="small" alignItems="center">
                                    <s-heading>{plan.name}</s-heading>
                                    <StatusBadge status={subscription.status} />
                                </s-stack>

                                <s-stack gap="none">
                                    <s-text variant="headingXl">{plan.priceFormatted}</s-text>
                                    <s-text tone="subdued">
                                        {plan.type === PLAN_TYPE.ONE_TIME
                                            ? "one-time payment"
                                            : plan.type === PLAN_TYPE.USAGE
                                                ? "metered billing"
                                                : `/${intervalLabel.toLowerCase()}`}
                                    </s-text>
                                </s-stack>

                                {/* Active discount */}
                                {plan.activeDiscount && (
                                    <s-banner tone="success">
                                        {plan.activeDiscount.percentage}% discount active
                                        {plan.activeDiscount.type === "LIMITED"
                                            ? ` for ${plan.activeDiscount.durationLimitInIntervals} billing cycle(s)`
                                            : " — forever"}
                                    </s-banner>
                                )}

                                {/* Active coupon */}
                                {subscription.coupon && (
                                    <s-banner tone="success">
                                        Coupon <strong>{subscription.coupon.code}</strong> active —{" "}
                                        {subscription.coupon.percentage}% off
                                        {subscription.coupon.durationLimitInIntervals
                                            ? ` for ${subscription.coupon.durationLimitInIntervals} billing cycle(s)`
                                            : " (applies for the life of this subscription)"}
                                    </s-banner>
                                )}

                                {isTrial && subscription.trialEndsAt && (
                                    <s-banner tone="info">
                                        Trial ends {new Date(subscription.trialEndsAt).toLocaleDateString()}
                                    </s-banner>
                                )}

                                {isCancelled && subscription.currentPeriodEnd && (
                                    <s-banner tone="warning">
                                        Cancelled — access until{" "}
                                        {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                                    </s-banner>
                                )}

                                {!isCancelled && subscription.currentPeriodEnd && (
                                    <s-text tone="subdued" variant="bodySm">
                                        Next billing: {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                                    </s-text>
                                )}

                                <s-button
                                    variant="secondary"
                                    onClick={() => { const path = getPlanDetailPath(plan.type, plan.id); if (path) navigate(path); }}
                                >
                                    View plan details
                                </s-button>

                                {/* Cancel button — cancelled subscription এ দেখাবে না */}
                                {!isCancelled && plan.type !== PLAN_TYPE.ONE_TIME && (
                                    <s-button
                                        variant="secondary"
                                        tone="critical"
                                        onClick={() => navigate("/app/plan-and-pricing/cancel")}
                                    >
                                        Cancel subscription
                                    </s-button>
                                )}
                            </s-stack>
                        </s-box>
                    </s-grid-item>

                    {/* Usage card */}
                    {subscription.usage && (
                        <s-grid-item>
                            <s-box border="base" borderRadius="large" padding="base">
                                <s-stack gap="small">
                                    <s-heading>Usage this period</s-heading>

                                    {subscription.usage.percentUsed >= 80 && (
                                        <s-banner tone="warning">
                                            {subscription.usage.percentUsed}% of cap used — consider upgrading.
                                        </s-banner>
                                    )}

                                    <s-stack gap="small-200">
                                        <s-stack direction="inline" justifyContent="space-between">
                                            <s-text>Used</s-text>
                                            <s-text variant="bodyMdMedium">{subscription.usage.totalFormatted}</s-text>
                                        </s-stack>
                                        <s-stack direction="inline" justifyContent="space-between">
                                            <s-text>Cap</s-text>
                                            <s-text variant="bodyMdMedium">{subscription.usage.capFormatted}</s-text>
                                        </s-stack>
                                        <s-stack direction="inline" justifyContent="space-between">
                                            <s-text>Remaining</s-text>
                                            <s-text variant="bodyMdMedium">{subscription.usage.remainingFormatted}</s-text>
                                        </s-stack>
                                        <s-stack direction="inline" justifyContent="space-between">
                                            <s-text tone="subdued">Usage</s-text>
                                            <s-badge tone={subscription.usage.percentUsed >= 80 ? "warning" : "neutral"}>
                                                {subscription.usage.percentUsed}%
                                            </s-badge>
                                        </s-stack>
                                    </s-stack>
                                </s-stack>
                            </s-box>
                        </s-grid-item>
                    )}

                    {/* Quick actions */}
                    <s-grid-item>
                        <s-box border="base" borderRadius="large" padding="base">
                            <s-stack gap="small">
                                <s-heading>Manage</s-heading>
                                <s-button variant="secondary" onClick={() => navigate("/app/plan-and-pricing")}>
                                    Change plan
                                </s-button>
                            </s-stack>
                        </s-box>
                    </s-grid-item>
                </s-grid>
            </s-section>
        </s-page>
    );
}
