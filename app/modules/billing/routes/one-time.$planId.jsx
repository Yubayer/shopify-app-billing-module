import { useLoaderData, useFetcher, useNavigate } from "react-router";
import { useState, useEffect } from "react";
import { authenticate } from "../shopify.server.js";
import { listOneTimeCharges } from "../models/oneTimeCharge.server.js";
import { getActivePlans } from "../models/plan.server.js";
import { getActiveSubscription } from "../models/subscription.server.js";
import { subscribeToPlan } from "../services/subscribe.server.js";
import { formatMoney } from "../index.js";
import { PLANS, getPlanConfig } from "../config/billing.config.js";
import { BILLING_ROUTES } from "../config/routes.config.js";

export async function loader({ request, params }) {
  const { session } = await authenticate.admin(request);
  const { planId } = params;

  const [dbPlans, currentSub, charges] = await Promise.all([
    getActivePlans(),
    getActiveSubscription(session.shop),
    listOneTimeCharges(session.shop),
  ]);

  const configMap = Object.fromEntries(PLANS.map((p) => [p.id, p]));
  const planConfig = getPlanConfig(planId) ?? {};
  const dbPlan = dbPlans.find((p) => p.id === planId);
  if (!dbPlan) throw new Response("Plan not found", { status: 404 });

  const alreadyPurchased = charges.some((c) => c.status === "ACCEPTED");

  return {
    plan: {
      ...dbPlan,
      ...planConfig,
      features: planConfig.features ?? dbPlan.metadata?.features ?? [],
      billingNote: planConfig.billingNote ?? dbPlan.metadata?.billingNote ?? "",
      priceFormatted: formatMoney(dbPlan.price, dbPlan.currency),
    },
    isCurrent: currentSub?.planId === planId,
    alreadyPurchased,
  };
}

export async function action({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const planId = formData.get("planId");
  try {
    const result = await subscribeToPlan({ admin, session, planId });
    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export default function OneTimePlanPage() {
  const { plan, isCurrent, alreadyPurchased } = useLoaderData();
  const navigate = useNavigate();
  const fetcher = useFetcher();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!fetcher.data) return;
    if (fetcher.data.confirmationUrl) { window.open(fetcher.data.confirmationUrl, "_top"); return; }
    setLoading(false);
  }, [fetcher.data, navigate]);

  function handlePurchase() {
    setLoading(true);
    const fd = new FormData();
    fd.append("planId", plan.id);
    fetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-page heading={plan.name} back-action={JSON.stringify({ url: BILLING_ROUTES.PRICING, label: "All plans" })}>
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}

      <s-section>
        <s-grid gridTemplateColumns="1fr 1fr" gap="large">
          <s-grid-item>
            <s-box>
              <s-stack gap="base">
                <s-badge tone="neutral">One-time purchase</s-badge>
                <s-stack gap="none">
                  <s-text variant="heading2xl">{plan.priceFormatted}</s-text>
                  <s-text tone="subdued">one-time · no recurring charges</s-text>
                </s-stack>
                <s-paragraph>{plan.description}</s-paragraph>
                <s-divider />
                <s-heading>What's included</s-heading>
                <s-stack gap="small-200">
                  {plan.features.map((f, i) => (
                    <s-stack key={i} direction="inline" gap="small-200" alignItems="center">
                      <s-icon source={f.included ? "CheckCircleIcon" : "XCircleIcon"} tone={f.included ? "success" : "subdued"} />
                      <s-text tone={f.included ? undefined : "subdued"}>{f.label}</s-text>
                    </s-stack>
                  ))}
                </s-stack>
              </s-stack>
            </s-box>
          </s-grid-item>

          <s-grid-item>
            <s-box border="base" borderRadius="large" padding="base">
              <s-stack gap="base">
                <s-heading>Purchase {plan.name}</s-heading>
                <s-banner tone="info">
                  This is a <strong>one-time payment</strong> of {plan.priceFormatted}. You will not be charged again.
                </s-banner>
                {alreadyPurchased || isCurrent ? (
                  <>
                    <s-banner tone="success">
                      You already own this plan. Enjoy lifetime access!
                    </s-banner>
                    <s-button disabled variant="secondary">Already purchased</s-button>
                  </>
                ) : (
                  <>
                    <s-button variant="primary" loading={loading} onClick={handlePurchase}>
                      Purchase for {plan.priceFormatted}
                    </s-button>
                    <s-text tone="subdued" variant="bodySm">
                      You'll be redirected to Shopify to confirm the purchase.
                    </s-text>
                  </>
                )}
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
        <s-banner tone="critical">
          Failed to load this plan. Please go back and try again.
        </s-banner>
      </s-section>
    </s-page>
  );
}
