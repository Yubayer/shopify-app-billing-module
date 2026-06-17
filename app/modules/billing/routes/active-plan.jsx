import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server.js";
import {
    getActiveSubscriptionWithDetails,
    dismissSubscriptionNotice,
} from "../models/subscription.server.js";
import { PLAN_TYPE } from "../config/billing.config.js";
import { BILLING_ROUTES, getPlanDetailPath } from "../config/routes.config.js";
import { BillingNotices } from "../components/BillingNotices.jsx";

export async function loader({ request }) {
    const { session } = await authenticate.admin(request);
    const subscription = await getActiveSubscriptionWithDetails(session.shop);
    return { subscription };
}

export async function action({ request }) {
    const { session } = await authenticate.admin(request);
    const formData = await request.formData();
    const intent = formData.get("intent");

    if (intent === "dismissNotice") {
        const subscription = await getActiveSubscriptionWithDetails(session.shop);
        if (!subscription) return { error: "No subscription found." };
        await dismissSubscriptionNotice(subscription.id, formData.get("noticeId"));
        return { success: true };
    }

    return { error: "Unknown intent." };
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

    if (!subscription) {
        return (
            <s-page heading="Home">
                <s-section>
                    <s-stack gap="base" alignItems="center">
                        <s-heading>No active subscription</s-heading>
                        <s-paragraph>
                            You're on the free plan. Upgrade anytime to unlock more features.
                        </s-paragraph>
                        <s-button variant="primary" href={BILLING_ROUTES.PRICING}>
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
            <BillingNotices notices={subscription.notices} />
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

                                {getPlanDetailPath(plan.type, plan.id) && (
                                    <s-button
                                        variant="secondary"
                                        href={getPlanDetailPath(plan.type, plan.id)}
                                    >
                                        View plan details
                                    </s-button>
                                )}

                                {/* Cancel button — cancelled subscription এ দেখাবে না */}
                                {!isCancelled && plan.type !== PLAN_TYPE.ONE_TIME && (
                                    <s-button
                                        variant="secondary"
                                        tone="critical"
                                        href={BILLING_ROUTES.CANCEL}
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
                                <s-button variant="secondary" href={BILLING_ROUTES.PRICING}>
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
