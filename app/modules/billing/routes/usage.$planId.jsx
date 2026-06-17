import { useLoaderData, useFetcher, useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { authenticate } from "../shopify.server.js";
import { getActiveDiscount } from "../models/discount.server.js";
import { getActivePlans } from "../models/plan.server.js";
import { getActiveSubscription, dismissSubscriptionNotice } from "../models/subscription.server.js";
import { getUsageTotal } from "../models/usage.server.js";
import { subscribeToPlan } from "../services/subscribe.server.js";
import { reportUsage } from "../services/usage.service.server.js";
import { formatMoney, formatMoneyNoDecimals, rewritePlanCapMentions } from "../index.js";
import { PLANS, getPlanConfig } from "../config/billing.config.js";
import { BILLING_CONFIG } from "../index.js";
import { BILLING_ROUTES } from "../config/routes.config.js";
import { BillingNotices } from "../components/BillingNotices.jsx";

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
  const planConfig = getPlanConfig(planId) ?? {};

  // Usage summary + plan discount in parallel
  const [usedCentsRaw, planDiscount] = await Promise.all([
    isCurrent && currentSub
      ? getUsageTotal(currentSub.id, currentSub.currentPeriodStart ?? currentSub.createdAt)
      : Promise.resolve(0),
    getActiveDiscount(planId),
  ]);

  const usedCents = usedCentsRaw;
  // Cap shown must reflect THIS subscription's actual enforced cap, not just
  // the plan template — admin cap-updates set effectiveUsageCap per
  // subscription (see prisma/schema/billing.prisma doc comment).
  const capCents = (isCurrent && currentSub?.effectiveUsageCap != null)
    ? currentSub.effectiveUsageCap
    : dbPlan.usageCap ?? 0;
  // The plan's marketing copy (description/billingNote/usageTerms/features)
  // is static prose written once in seed data, so it can't auto-update when
  // one merchant gets a cap override. Rewrite every literal mention of the
  // plan's default cap ("$500") to this merchant's actual cap ("$1,200")
  // so the page shows one consistent number, not two.
  const hasCustomCap = isCurrent
    && currentSub?.effectiveUsageCap != null
    && currentSub.effectiveUsageCap !== (dbPlan.usageCap ?? 0);
  const planDefaultCapText = formatMoneyNoDecimals(dbPlan.usageCap ?? 0, dbPlan.currency);
  const effectiveCapText = formatMoneyNoDecimals(capCents, dbPlan.currency);
  const usagePercent = capCents > 0 ? Math.min((usedCents / capCents) * 100, 100) : 0;
  const isNearCap = usagePercent >= 80;

  const rawPlan = {
    ...dbPlan,
    ...planConfig,
    features: planConfig.features ?? dbPlan.metadata?.features ?? [],
    description: planConfig.description ?? dbPlan.metadata?.description ?? "",
    billingNote: planConfig.billingNote ?? dbPlan.metadata?.billingNote ?? "",
    usageTerms: planConfig.usageTerms ?? dbPlan.metadata?.usageTerms ?? "",
  };

  return {
    plan: {
      ...(hasCustomCap ? rewritePlanCapMentions(rawPlan, planDefaultCapText, effectiveCapText) : rawPlan),
      capFormatted: formatMoney(capCents, dbPlan.currency),
      planDiscount: planDiscount ? {
        percentage: planDiscount.percentage,
        type: planDiscount.type,
        durationLimitInIntervals: planDiscount.durationLimitInIntervals,
      } : null,
    },
    isCurrent,
    currentSubscriptionStatus: currentSub?.status ?? null,
    currentPeriodEnd: currentSub?.currentPeriodEnd?.toISOString() ?? null,
    notices: isCurrent ? (currentSub?.metadata?.notices ?? []) : [],
    usedCents,
    usedFormatted: formatMoney(usedCents, dbPlan.currency),
    capCents,
    hasCustomCap,
    usagePercent: Math.round(usagePercent),
    isNearCap,
    isTestMode: BILLING_CONFIG.testMode,
  };
}

export async function action({ request, params }) {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "dismissNotice") {
    const currentSub = await getActiveSubscription(session.shop);
    if (!currentSub) return { error: "No subscription found." };
    await dismissSubscriptionNotice(currentSub.id, formData.get("noticeId"));
    return { success: true };
  }

  // Subscribe to plan
  if (!intent || intent === "subscribe") {
    const planId = formData.get("planId");
    try {
      const result = await subscribeToPlan({ admin, session, planId });
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  // Add test usage charge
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

  return { error: "Unknown intent" };
}

export default function UsagePlanPage() {
  const {
    plan, isCurrent, usedFormatted, usagePercent, isNearCap, isTestMode,
    currentSubscriptionStatus, currentPeriodEnd, notices,
  } = useLoaderData();
  const isCancelled = currentSubscriptionStatus === "CANCELLED";
  const navigate = useNavigate();
  const fetcher = useFetcher();
  const chargeFetcher = useFetcher();
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("Test usage charge");

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.confirmationUrl) { window.open(fetcher.data.confirmationUrl, "_top"); return; }
    setLoading(false);
  }, [fetcher.data]);

  // Reload after successful charge to update usage summary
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
    fetcher.submit(fd, { method: "POST" });
  }

  function handleTestCharge() {
    const fd = new FormData();
    fd.append("intent", "testCharge");
    fd.append("amount", amount);
    fd.append("description", description);
    chargeFetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-page heading={plan.name} back-action={JSON.stringify({ url: BILLING_ROUTES.PRICING, label: "All plans" })}>
      {fetcher.data?.error && (
        <s-banner tone="critical">{fetcher.data.error}</s-banner>
      )}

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
                <s-badge tone="neutral">Usage-based billing</s-badge>
                <s-stack gap="none">
                  <s-text variant="heading2xl">$0</s-text>
                  <s-text tone="subdued">to start · pay only for usage</s-text>
                </s-stack>
                <s-paragraph>{plan.description}</s-paragraph>

                <s-banner tone="info">
                  <s-stack gap="small-200">
                    <s-text><strong>How billing works</strong></s-text>
                    <s-text>{plan.usageTerms}</s-text>
                    <s-text>Monthly cap: <strong>{plan.capFormatted}</strong> — you'll never pay more.</s-text>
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

          {/* Right: Subscribe + Usage summary + Test charge */}
          <s-grid-item>
            <s-stack gap="base">
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="base">
                  <s-heading>Activate usage billing</s-heading>
                  <s-text tone="subdued">{plan.billingNote}</s-text>

                  {isCurrent ? (
                    <>
                      <s-button disabled variant="secondary">Current plan</s-button>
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

                      {/* Usage summary */}
                      <s-divider />
                      <s-heading>Current period usage</s-heading>

                      {isNearCap && (
                        <s-banner tone="warning">
                          You've used <strong>{usagePercent}%</strong> of your monthly cap. Consider upgrading to avoid interruptions.
                        </s-banner>
                      )}

                      <s-stack gap="small-200">
                        <s-stack direction="inline" gap="base" justifyContent="space-between">
                          <s-text>Used this period</s-text>
                          <s-text><strong>{usedFormatted}</strong></s-text>
                        </s-stack>
                        <s-stack direction="inline" gap="base" justifyContent="space-between">
                          <s-text>Monthly cap</s-text>
                          <s-text><strong>{plan.capFormatted}</strong></s-text>
                        </s-stack>
                        <s-stack direction="inline" gap="base" justifyContent="space-between">
                          <s-text tone="subdued">Usage</s-text>
                          <s-text tone={isNearCap ? "caution" : "subdued"}>{usagePercent}%</s-text>
                        </s-stack>
                      </s-stack>
                    </>
                  ) : (
                    <>
                      <s-banner tone="neutral">
                        You won't be charged until you actually use the service. Usage is calculated and billed monthly.
                      </s-banner>
                      <s-button variant="primary" loading={loading} onClick={handleSubscribe}>
                        Activate usage billing
                      </s-button>
                      <s-text tone="subdued" variant="bodySm">
                        Shopify will ask you to approve a usage cap of {plan.capFormatted}/month.
                      </s-text>
                    </>
                  )}
                </s-stack>
              </s-box>

              {/* Test charge panel — only visible when on this plan + test mode */}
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
                      placeholder="e.g. 1.00"
                      min="0.01"
                      step="0.01"
                    />
                    <s-text-field
                      label="Description"
                      value={description}
                      onInput={(e) => setDescription(e.target.value)}
                      placeholder="e.g. 100 orders processed"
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
