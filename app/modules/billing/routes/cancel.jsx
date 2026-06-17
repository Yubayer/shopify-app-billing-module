import { redirect, useLoaderData, useNavigate, useSubmit } from "react-router";
import { useState } from "react";
import { authenticate } from "../shopify.server.js";
import { getActiveSubscriptionWithDetails } from "../models/subscription.server.js";
import { cancelSubscription } from "../services/cancel.server.js";

export async function loader({ request }) {
  const { session } = await authenticate.admin(request);
  const subscription = await getActiveSubscriptionWithDetails(session.shop);

  if (!subscription) {
    return redirect("/app/plan-and-pricing");
  }

  return { subscription };
}

export async function action({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();
  const prorate = formData.get("prorate") === "true";

  await cancelSubscription({ admin, session, prorate });

  return redirect("/app/plan-and-pricing");
}

export default function CancelPage() {
  const { subscription } = useLoaderData();
  const navigate = useNavigate();
  const submit = useSubmit();
  const [selected, setSelected] = useState(null); // "now" | "period_end"

  const plan = subscription.plan;
  const periodEnd = subscription.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString("en-US", {
      year: "numeric", month: "long", day: "numeric",
    })
    : null;

  function handleConfirm() {
    if (!selected) return;
    const formData = new FormData();
    formData.append("prorate", selected === "now" ? "true" : "false");
    submit(formData, { method: "POST" });
  }

  return (
    <s-page heading="Cancel subscription">
      <s-layout>
        <s-layout-section>

          {/* Current plan info */}
          <s-card>
            <s-box padding="base">
              <s-stack gap="small">
                <s-text variant="headingMd">Current plan: {plan.name}</s-text>
                <s-text tone="subdued">
                  {plan.priceFormatted}
                  {plan.interval === "ANNUAL" ? "/year" : "/month"}
                </s-text>
                {periodEnd && (
                  <s-text tone="subdued">
                    Current billing period ends: <strong>{periodEnd}</strong>
                  </s-text>
                )}
                {subscription.coupon && (
                  <s-text tone="subdued">
                    Active coupon: {subscription.coupon.code} ({subscription.coupon.percentage}% off)
                  </s-text>
                )}
              </s-stack>
            </s-box>
          </s-card>

          {/* Cancel options */}
          <s-card heading="Cancellation options">
            <s-box padding="base">
              <s-stack gap="base">

                {/* Option 1: Cancel now */}
                <s-box
                  border="base"
                  borderRadius="large"
                  padding="base"
                  style={{ cursor: "pointer", background: selected === "now" ? "var(--s-color-bg-surface-selected, #f0f0ff)" : undefined }}
                  onClick={() => setSelected("now")}
                >
                  <s-stack gap="small">
                    <s-stack direction="inline" gap="small" align="center">
                      <input
                        type="radio"
                        name="cancel-type"
                        value="now"
                        checked={selected === "now"}
                        onChange={() => setSelected("now")}
                      />
                      <s-text variant="headingSm">Cancel now — get partial refund</s-text>
                    </s-stack>
                    <s-text tone="subdued" variant="bodySm">
                      Your subscription ends immediately. Shopify will refund the unused
                      portion of the current billing period.
                    </s-text>
                    <s-badge tone="success">Partial refund</s-badge>
                  </s-stack>
                </s-box>

                {/* Option 2: Cancel at period end */}
                <s-box
                  border="base"
                  borderRadius="large"
                  padding="base"
                  style={{ cursor: "pointer", background: selected === "period_end" ? "var(--s-color-bg-surface-selected, #f0f0ff)" : undefined }}
                  onClick={() => setSelected("period_end")}
                >
                  <s-stack gap="small">
                    <s-stack direction="inline" gap="small" align="center">
                      <input
                        type="radio"
                        name="cancel-type"
                        value="period_end"
                        checked={selected === "period_end"}
                        onChange={() => setSelected("period_end")}
                      />
                      <s-text variant="headingSm">
                        Cancel at period end{periodEnd ? ` — ${periodEnd}` : ""}
                      </s-text>
                    </s-stack>
                    <s-text tone="subdued" variant="bodySm">
                      You keep full access until your current billing period ends.
                      No refund, no future charges.
                    </s-text>
                    <s-badge tone="info">Access until {periodEnd ?? "period end"}</s-badge>
                  </s-stack>
                </s-box>

              </s-stack>
            </s-box>
          </s-card>

          {/* Warning */}
          <s-banner tone="warning">
            After cancellation, you will lose access to all{" "}
            <strong>{plan.name}</strong> features. You can re-subscribe at any time.
          </s-banner>

          {/* Actions */}
          <s-box padding="base">
            <s-stack direction="inline" gap="small">
              <s-button
                variant="primary"
                tone="critical"
                disabled={!selected || undefined}
                onClick={handleConfirm}
              >
                Confirm cancellation
              </s-button>
              <s-button variant="secondary" onClick={() => navigate("/app/plan-and-pricing")}>
                Keep my subscription
              </s-button>
            </s-stack>
          </s-box>

        </s-layout-section>
      </s-layout>
    </s-page>
  );
}

export function ErrorBoundary() {
  return (
    <s-page heading="Something went wrong">
      <s-section>
        <s-banner tone="critical">
          Failed to load cancellation page. Please try again.
        </s-banner>
      </s-section>
    </s-page>
  );
}