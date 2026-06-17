/**
 * ─── Billing Admin — Single Shop ─────────────────────────────────────────────
 */
import { useLoaderData, useActionData, useFetcher } from "react-router";
import { useState, useRef, useEffect } from "react";
import { requireBillingAdmin } from "../admin/auth.server.js";
import { unauthenticated } from "../shopify.server.js";
import { getActiveSubscriptionWithDetails } from "../models/subscription.server.js";
import { getConfig } from "../models/billingConfig.server.js";
import { getPlanConfig } from "../config/billing.config.js";
import { formatMoney } from "../index.js";
import { extendTrial } from "../services/trialExtend.server.js";
import { updateCappedAmount } from "../services/capUpdate.server.js";
import { addSubscriptionNotice } from "../models/subscription.server.js";
import db from "../db.server.js";

export async function loader({ request, params }) {
  await requireBillingAdmin(request);
  const shop = decodeURIComponent(params.shop);

  const [subscription, oneTimeCharges, auditLogs, installation] = await Promise.all([
    getActiveSubscriptionWithDetails(shop),
    db.billingOneTimeCharge.findMany({
      where: { shop },
      orderBy: { createdAt: "desc" },
    }),
    db.billingAuditLog.findMany({
      where: { shop },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.billingInstallation.findUnique({ where: { shop } }),
  ]);

  // Coupon redemptions with subscription link
  const couponRedemptions = await db.billingCouponRedemption.findMany({
    where: { shop },
    include: {
      coupon: { select: { code: true, percentage: true, durationLimitInIntervals: true } },
    },
    orderBy: { redeemedAt: "desc" },
  });

  // Usage warning config
  const warningPct = await getConfig("usage_warning_percent", shop) ?? 80;

  // Usage records (if usage plan)
  let usageRecords = [];
  const usedCents = subscription?.usage?.total ?? 0;
  const usedFormatted = subscription?.usage?.totalFormatted ?? formatMoney(0, "USD");
  const usagePct = subscription?.usage?.percentUsed ?? 0;

  if (subscription?.plan?.usageCapped) {
    usageRecords = await db.billingUsageRecord.findMany({
      where: { subscriptionId: subscription.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }).then((rows) =>
      rows.map((r) => ({
        id: r.id,
        description: r.description,
        price: r.price,
        priceFormatted: formatMoney(r.price, r.currency ?? "USD"),
        createdAt: r.createdAt.toISOString(),
      }))
    );
  }

  return {
    shop,
    subscription,
    oneTimeCharges: oneTimeCharges.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      test: c.test,
      price: c.price,
      priceFormatted: formatMoney(c.price, c.currency),
      createdAt: c.createdAt.toISOString(),
    })),
    couponRedemptions: couponRedemptions.map((r) => ({
      id: r.id,
      code: r.coupon.code,
      percentage: r.coupon.percentage,
      cycles: r.coupon.durationLimitInIntervals,
      subscriptionId: r.subscriptionId,
      isCurrentSub: r.subscriptionId === subscription?.id,
      redeemedAt: r.redeemedAt.toISOString(),
    })),
    usedFormatted,
    usagePct: Math.round(usagePct),
    usageRecords,
    auditLogs: auditLogs.map((l) => ({
      id: l.id,
      event: l.event,
      source: l.source,
      createdAt: l.createdAt.toISOString(),
      payload: JSON.stringify(l.payload ?? {}),
    })),
    installation: installation ? {
      installedAt: installation.installedAt.toISOString(),
      uninstalledAt: installation.uninstalledAt?.toISOString() ?? null,
      isActive: installation.isActive,
    } : null,
    warningPct,
  };
}

export async function action({ request, params }) {
  await requireBillingAdmin(request);
  const shop = decodeURIComponent(params.shop);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "extendGrace") {
    const days = parseInt(formData.get("days") ?? "3", 10);
    if (!days || days < 1 || days > 365) return { error: "Days must be between 1 and 365." };
    const sub = await db.billingSubscription.findFirst({
      where: { shop, status: { notIn: ["CANCELLED", "EXPIRED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) return { error: "No active subscription found." };
    const endsAt = new Date(Date.now() + days * 86_400_000);
    await db.billingSubscription.update({
      where: { id: sub.id },
      data: { gracePeriodEndsAt: endsAt },
    });
    return { success: `Grace period extended by ${days} day(s) until ${endsAt.toLocaleDateString()}.` };
  }

  if (intent === "extendTrial") {
    const days = parseInt(formData.get("days") ?? "7", 10);

    const sub = await db.billingSubscription.findFirst({
      where: { shop, status: { notIn: ["CANCELLED", "EXPIRED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) return { error: "No subscription found to extend." };

    try {
      // Admin dashboard request isn't a Shopify-embedded request, so we can't
      // use authenticate.admin(request) here — it has no session for `shop`.
      // unauthenticated.admin(shop) uses the shop's stored offline token instead.
      const { admin } = await unauthenticated.admin(shop);
      const result = await extendTrial({ admin, shop, subscriptionId: sub.id, days });
      return {
        success: `Trial extended by ${days} day(s) — now ends ${result.trialEndsAt.toLocaleDateString()}.`,
      };
    } catch (err) {
      return { error: err.message };
    }
  }

  if (intent === "updateCap") {
    const newCapDollars = parseFloat(formData.get("newCap") ?? "0");
    if (!newCapDollars || newCapDollars <= 0) return { error: "Enter a valid cap amount." };
    const newCapCents = Math.round(newCapDollars * 100);
    const sub = await db.billingSubscription.findFirst({
      where: { shop, status: { in: ["ACTIVE", "TRIAL"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) return { error: "No active subscription found." };

    try {
      // Same fix as extendTrial/cancelSub: admin dashboard isn't a
      // Shopify-embedded request, use unauthenticated.admin(shop).
      const { admin } = await unauthenticated.admin(shop);
      const { confirmationUrl } = await updateCappedAmount({
        admin, shop, subscriptionId: sub.id, newCapCents,
      });

      // Shopify requires the MERCHANT to approve this — we can't auto-approve
      // on their behalf. Track the pending change + surface a notice banner
      // on the merchant's billing page with the approval link.
      await db.billingSubscription.update({
        where: { id: sub.id },
        data: { pendingCapAmount: newCapCents, pendingCapUpdatedAt: new Date() },
      });
      await addSubscriptionNotice(sub.id, {
        type: "CAP_PENDING_APPROVAL",
        tone: "warning",
        message: `Your usage cap is being updated to ${formatMoney(newCapCents, sub.currency)}/month. Please approve this change.`,
        actionUrl: confirmationUrl,
        actionLabel: "Approve on Shopify",
      });

      // NOTE: this app has no outbound email/Slack integration, so the admin
      // must relay this link to the merchant manually via whatever channel
      // they already use — the link is also shown automatically as a banner
      // on the merchant's own billing page the next time they visit it.
      return {
        success: `Cap update to ${formatMoney(newCapCents, sub.currency)}/month sent to Shopify — awaiting merchant approval.`,
        confirmationUrl,
      };
    } catch (err) {
      return { error: err.message };
    }
  }

  if (intent === "cancelSub") {
    const prorate = formData.get("prorate") !== "false"; // default true (cancel now)

    const sub = await db.billingSubscription.findFirst({
      where: { shop, status: { notIn: ["CANCELLED", "EXPIRED"] } },
      orderBy: { createdAt: "desc" },
    });
    if (!sub) return { error: "No active subscription to cancel." };

    // Cancel via Shopify API if we have a shopifySubscriptionId
    if (sub.shopifySubscriptionId) {
      try {
        // Same fix as extendTrial: this admin dashboard request isn't a
        // Shopify-embedded request, so authenticate.admin(request) has no
        // session for `shop`. unauthenticated.admin(shop) uses the shop's
        // stored offline token instead.
        const { admin } = await unauthenticated.admin(shop);
        const res = await admin.graphql(`#graphql
          mutation AppSubscriptionCancel($id: ID!, $prorate: Boolean) {
            appSubscriptionCancel(id: $id, prorate: $prorate) {
              userErrors { field message }
              appSubscription { id status }
            }
          }
        `, { variables: { id: sub.shopifySubscriptionId, prorate } });
        const json = await res.json();
        const userErrors = json?.data?.appSubscriptionCancel?.userErrors ?? [];
        if (userErrors.length) {
          return { error: `Shopify error: ${userErrors.map((e) => e.message).join(", ")}` };
        }
      } catch (err) {
        return { error: `Shopify API error: ${err.message}` };
      }
    }

    const cancelledAt = new Date();
    let currentPeriodEnd = sub.currentPeriodEnd ?? null;
    if (!prorate && !currentPeriodEnd) {
      const intervalDays = sub.interval === "ANNUAL" ? 365 : 30;
      currentPeriodEnd = new Date(cancelledAt.getTime() + intervalDays * 86_400_000);
    }

    await db.billingSubscription.update({
      where: { id: sub.id },
      data: {
        status: "CANCELLED",
        cancelledAt,
        ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
      },
    });

    const msg = prorate
      ? "Subscription cancelled immediately via Shopify. Unused period will be refunded."
      : `Subscription cancelled. Merchant retains access until ${(currentPeriodEnd ?? new Date()).toLocaleDateString()}.`;
    return { success: msg };
  }

  return { error: "Unknown intent." };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function statusTone(s) {
  return {
    ACTIVE: "success", TRIAL: "info", FROZEN: "warning", PAUSED: "warning",
    CANCELLED: "critical", EXPIRED: "critical", PENDING: "neutral",
    ACCEPTED: "success", DECLINED: "critical",
  }[s] ?? "neutral";
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function InfoRow({ label, value }) {
  return (
    <s-stack direction="inline" gap="base" padding="small none">
      <s-box style={{ minWidth: "140px" }}>
        <s-text tone="subdued" variant="bodySm">{label}</s-text>
      </s-box>
      <s-text>{value ?? "—"}</s-text>
    </s-stack>
  );
}


function PayloadViewer({ payload }) {
  const [open, setOpen] = useState(false);

  let parsed = null;
  let keys = [];
  try {
    parsed = JSON.parse(payload);
    keys = Object.keys(parsed);
  } catch {
    return <s-text tone="subdued" variant="bodySm">{payload}</s-text>;
  }

  if (keys.length === 0) return <s-text tone="subdued" variant="bodySm">—</s-text>;

  const summary = keys
    .filter((k) => typeof parsed[k] !== "object" || parsed[k] === null)
    .slice(0, 3)
    .map((k) => {
      const val = String(parsed[k] ?? "");
      const short = val.length > 30 ? val.slice(val.lastIndexOf("/") + 1) : val;
      return (
        <span key={k} style={{ marginRight: 10 }}>
          <span style={{ color: "var(--s-color-text-subdued, #6b7280)", fontSize: 13 }}>{k}</span>
          <span style={{ marginLeft: 4, fontWeight: 500, fontSize: 13 }}>{short}</span>
        </span>
      );
    });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "var(--s-color-text, #111)" }}>{summary}</span>
        {keys.length > 0 && (
          <button
            onClick={() => setOpen((o) => !o)}
            style={{
              fontSize: 12,
              padding: "3px 10px",
              borderRadius: 4,
              border: "1px solid var(--s-color-border, #ddd)",
              background: "transparent",
              cursor: "pointer",
              color: "var(--s-color-text-subdued, #6b7280)",
              whiteSpace: "nowrap",
            }}
          >
            {open ? "▲ Hide" : "▼ Show all"}
          </button>
        )}
      </div>
      {open && (
        <pre style={{
          marginTop: 8,
          padding: "12px 14px",
          background: "var(--s-color-bg-surface-secondary, #f6f6f7)",
          borderRadius: 6,
          fontSize: 13,
          lineHeight: 1.7,
          whiteSpace: "pre-wrap",
          wordBreak: "break-all",
          color: "var(--s-color-text, #111)",
          border: "1px solid var(--s-color-border, #e0e0e0)",
        }}>
          {JSON.stringify(parsed, null, 2)}
        </pre>
      )}
    </div>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function AdminShopDetail() {
  const {
    shop, subscription: sub, oneTimeCharges,
    usedFormatted, usagePct, usageRecords, auditLogs,
    couponRedemptions, installation, warningPct,
  } = useLoaderData();

  const actionData = useActionData();
  const graceFetcher = useFetcher();
  const capFetcher = useFetcher();
  const cancelFetcher = useFetcher();
  const trialFetcher = useFetcher();

  const [graceDays, setGraceDays] = useState("3");
  const [newCap, setNewCap] = useState("");

  useEffect(() => {
    if (capFetcher.data?.success) setNewCap("");
  }, [capFetcher.data]);
  const [trialDays, setTrialDays] = useState("7");
  const [cancelProrate, setCancelProrate] = useState(true); // true=now+refund, false=period_end
  const cancelModalRef = useRef(null);

  const isUsage = sub?.plan?.usageCapped;

  // Bug fix: plan type from PLANS config, not DB metadata
  const planConfig = sub ? getPlanConfig(sub.plan?.id) : null;
  const planType = planConfig?.type ?? sub?.plan?.metadata?.type ?? "—";

  function submitAction(intent, extra = {}) {
    const fd = new FormData();
    fd.append("intent", intent);
    Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
    if (intent === "extendGrace") graceFetcher.submit(fd, { method: "POST" });
    else if (intent === "updateCap") capFetcher.submit(fd, { method: "POST" });
    else if (intent === "extendTrial") trialFetcher.submit(fd, { method: "POST" });
    else if (intent === "cancelSub") {
      fd.append("prorate", cancelProrate ? "true" : "false");
      cancelFetcher.submit(fd, { method: "POST" });
      if (cancelModalRef.current) cancelModalRef.current.hideOverlay();
    }
  }

  return (
    <s-page
      heading={shop}
      back-action={JSON.stringify({ url: "/billing-admin", label: "All Shops" })}
    >
      {actionData?.error && <s-banner tone="critical">{actionData.error}</s-banner>}
      {actionData?.success && <s-banner tone="success">{actionData.success}</s-banner>}

      {/* ── Installation status ──────────────────────────────────────────── */}
      {installation && (
        <s-section heading="Installation">
          <s-box border="base" borderRadius="large" padding="base">
            <s-stack direction="inline" gap="large">
              <s-stack gap="none">
                <s-text tone="subdued" variant="bodySm">Status</s-text>
                <s-badge tone={installation.isActive ? "success" : "critical"}>
                  {installation.isActive ? "Installed" : "Uninstalled"}
                </s-badge>
              </s-stack>
              <s-stack gap="none">
                <s-text tone="subdued" variant="bodySm">Installed at</s-text>
                <s-text>{fmtDate(installation.installedAt)}</s-text>
              </s-stack>
              {installation.uninstalledAt && (
                <s-stack gap="none">
                  <s-text tone="subdued" variant="bodySm">Uninstalled at</s-text>
                  <s-text>{fmtDate(installation.uninstalledAt)}</s-text>
                </s-stack>
              )}
            </s-stack>
          </s-box>
        </s-section>
      )}

      {/* ── Subscription + One-time ──────────────────────────────────────── */}
      <s-section heading="Subscription">
        <s-grid gridTemplateColumns="1fr 1fr" gap="base">

          {/* Current subscription */}
          <s-grid-item>
            <s-box border="base" borderRadius="large" padding="base">
              <s-stack gap="small">
                <s-text variant="headingSm">Current Subscription</s-text>
                {!sub ? (
                  <s-banner tone="neutral">No active subscription for this shop.</s-banner>
                ) : (
                  <s-stack gap="none">
                    <InfoRow label="Status"
                      value={<s-badge tone={statusTone(sub.status)}>{sub.status}</s-badge>} />
                    <InfoRow label="Plan" value={sub.plan?.name} />
                    <InfoRow label="Type" value={planType} />
                    <InfoRow label="Interval" value={sub.interval} />
                    <InfoRow label="Price" value={sub.plan?.priceFormatted} />
                    {sub.plan?.activeDiscount && (
                      <InfoRow label="Discount"
                        value={
                          <s-stack direction="inline" gap="small-200" alignItems="center">
                            <s-badge tone="success">
                              {sub.plan.activeDiscount.percentage}% off
                            </s-badge>
                            <s-text tone="subdued" variant="bodySm">
                              {sub.plan.activeDiscount.type === "LIMITED"
                                ? `${sub.plan.activeDiscount.durationLimitInIntervals} cycles`
                                : "forever"}
                              {sub.plan.activeDiscount.expiresAt
                                ? ` · expires ${fmtDate(sub.plan.activeDiscount.expiresAt)}`
                                : ""}
                            </s-text>
                          </s-stack>
                        }
                      />
                    )}
                    {sub.coupon && (
                      <InfoRow label="Coupon"
                        value={
                          <s-stack direction="inline" gap="small-200" alignItems="center">
                            <s-badge tone="success">{sub.coupon.code}</s-badge>
                            <s-text tone="subdued" variant="bodySm">
                              {sub.coupon.percentage}% off
                              {sub.coupon.durationLimitInIntervals
                                ? ` · ${sub.coupon.durationLimitInIntervals} cycles`
                                : " · forever"}
                            </s-text>
                          </s-stack>
                        }
                      />
                    )}
                    <InfoRow label="Trial ends" value={fmtDate(sub.trialEndsAt)} />
                    <InfoRow label="Period end" value={fmtDate(sub.currentPeriodEnd)} />
                    <InfoRow label="Grace ends" value={fmtDate(sub.gracePeriodEndsAt)} />
                    <InfoRow label="Test mode"
                      value={sub.test
                        ? <s-badge tone="warning">YES</s-badge>
                        : <s-text tone="subdued">No</s-text>} />
                    <InfoRow label="Shopify ID"
                      value={<s-text variant="bodySm">{sub.shopifySubscriptionId}</s-text>} />
                    <InfoRow label="Created" value={fmtDate(sub.createdAt)} />
                  </s-stack>
                )}
              </s-stack>
            </s-box>
          </s-grid-item>

          {/* One-time charges + Coupon redemptions */}
          <s-grid-item>
            <s-stack gap="base">
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="small">
                  <s-text variant="headingSm">One-time Charges</s-text>
                  {oneTimeCharges.length === 0 ? (
                    <s-text tone="subdued">No one-time charges.</s-text>
                  ) : (
                    <s-table>
                      <s-table-header-row>
                        <s-table-header>Name</s-table-header>
                        <s-table-header>Price</s-table-header>
                        <s-table-header>Status</s-table-header>
                        <s-table-header>Date</s-table-header>
                      </s-table-header-row>
                      <s-table-body>
                        {oneTimeCharges.map((c) => (
                          <s-table-row key={c.id}>
                            <s-table-cell>{c.name}</s-table-cell>
                            <s-table-cell>{c.priceFormatted}</s-table-cell>
                            <s-table-cell>
                              <s-badge tone={statusTone(c.status)}>{c.status}</s-badge>
                            </s-table-cell>
                            <s-table-cell>
                              <s-text tone="subdued">{fmtDate(c.createdAt)}</s-text>
                            </s-table-cell>
                          </s-table-row>
                        ))}
                      </s-table-body>
                    </s-table>
                  )}
                </s-stack>
              </s-box>

              {couponRedemptions.length > 0 && (
                <s-box border="base" borderRadius="large" padding="base">
                  <s-stack gap="small">
                    <s-text variant="headingSm">Coupon Redemptions</s-text>
                    <s-table>
                      <s-table-header-row>
                        <s-table-header>Code</s-table-header>
                        <s-table-header>Discount</s-table-header>
                        <s-table-header>Subscription</s-table-header>
                        <s-table-header>Redeemed</s-table-header>
                      </s-table-header-row>
                      <s-table-body>
                        {couponRedemptions.map((r) => (
                          <s-table-row key={r.id}>
                            <s-table-cell>
                              <s-text variant="bodyMdMedium">{r.code}</s-text>
                            </s-table-cell>
                            <s-table-cell>
                              <s-badge tone="success">{r.percentage}% off</s-badge>
                            </s-table-cell>
                            <s-table-cell>
                              {r.isCurrentSub
                                ? <s-badge tone="success">Current</s-badge>
                                : <s-badge tone="neutral">Past</s-badge>}
                            </s-table-cell>
                            <s-table-cell>
                              <s-text tone="subdued">{fmtDate(r.redeemedAt)}</s-text>
                            </s-table-cell>
                          </s-table-row>
                        ))}
                      </s-table-body>
                    </s-table>
                  </s-stack>
                </s-box>
              )}
            </s-stack>
          </s-grid-item>
        </s-grid>
      </s-section>

      {/* ── Usage ────────────────────────────────────────────────────────── */}
      {isUsage && (
        <s-section heading="Usage This Period">
          <s-grid gridTemplateColumns="1fr 1fr" gap="base">
            <s-grid-item>
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="small">
                  {usagePct >= warningPct && (
                    <s-banner tone="warning">
                      {usagePct}% of cap used — approaching limit.
                    </s-banner>
                  )}
                  <s-stack gap="none">
                    <InfoRow label="Used this period"
                      value={<s-text variant="bodyMdMedium">{usedFormatted}</s-text>} />
                    <InfoRow label="Monthly cap"
                      value={<s-text variant="bodyMdMedium">{sub.plan.capFormatted}</s-text>} />
                    <InfoRow label="Remaining"
                      value={<s-text variant="bodyMdMedium">{sub.usage?.remainingFormatted ?? "—"}</s-text>} />
                    <InfoRow label="Usage %"
                      value={
                        <s-badge tone={usagePct >= warningPct ? "warning" : "neutral"}>
                          {usagePct}%
                        </s-badge>
                      }
                    />
                  </s-stack>
                </s-stack>
              </s-box>
            </s-grid-item>

            <s-grid-item>
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="small">
                  <s-text variant="headingSm">Recent Usage Records</s-text>
                  {usageRecords.length === 0 ? (
                    <s-text tone="subdued">No usage records yet.</s-text>
                  ) : (
                    <s-table>
                      <s-table-header-row>
                        <s-table-header>Description</s-table-header>
                        <s-table-header>Amount</s-table-header>
                        <s-table-header>Date</s-table-header>
                      </s-table-header-row>
                      <s-table-body>
                        {usageRecords.map((r) => (
                          <s-table-row key={r.id}>
                            <s-table-cell>{r.description}</s-table-cell>
                            <s-table-cell>{r.priceFormatted}</s-table-cell>
                            <s-table-cell>
                              <s-text tone="subdued">{fmtDate(r.createdAt)}</s-text>
                            </s-table-cell>
                          </s-table-row>
                        ))}
                      </s-table-body>
                    </s-table>
                  )}
                </s-stack>
              </s-box>
            </s-grid-item>
          </s-grid>
        </s-section>
      )}

      {/* ── Actions ──────────────────────────────────────────────────────── */}
      <s-section heading="Actions">
        <s-grid gridTemplateColumns="1fr 1fr 1fr 1fr" gap="base">

          {/* Extend grace */}
          <s-grid-item>
            <s-box border="base" borderRadius="large" padding="base">
              <s-stack gap="small">
                <s-text variant="headingSm">Extend Grace Period</s-text>
                <s-text tone="subdued" variant="bodySm">
                  Merchant retains access this many extra days after payment failure.
                </s-text>
                {graceFetcher.data?.success && (
                  <s-banner tone="success">{graceFetcher.data.success}</s-banner>
                )}
                {graceFetcher.data?.error && (
                  <s-banner tone="critical">{graceFetcher.data.error}</s-banner>
                )}
                <s-text-field
                  type="number"
                  label="Days"
                  min="1"
                  max="365"
                  value={graceDays}
                  onInput={(e) => setGraceDays(e.target.value)}
                />
                <s-button
                  loading={graceFetcher.state === "submitting"}
                  onClick={() => submitAction("extendGrace", { days: graceDays })}
                >
                  Extend grace period
                </s-button>
              </s-stack>
            </s-box>
          </s-grid-item>

          {/* Extend trial */}
          <s-grid-item>
            <s-box border="base" borderRadius="large" padding="base">
              <s-stack gap="small">
                <s-text variant="headingSm">Extend Trial</s-text>
                <s-text tone="subdued" variant="bodySm">
                  Gives the merchant extra free days before paid billing starts (1–1000 days).
                </s-text>
                {trialFetcher.data?.success && (
                  <s-banner tone="success">{trialFetcher.data.success}</s-banner>
                )}
                {trialFetcher.data?.error && (
                  <s-banner tone="critical">{trialFetcher.data.error}</s-banner>
                )}
                <s-text-field
                  type="number"
                  label="Days"
                  min="1"
                  max="1000"
                  value={trialDays}
                  onInput={(e) => setTrialDays(e.target.value)}
                />
                <s-button
                  loading={trialFetcher.state === "submitting"}
                  disabled={!sub || sub.status === "CANCELLED"}
                  onClick={() => submitAction("extendTrial", { days: trialDays })}
                >
                  Extend trial
                </s-button>
              </s-stack>
            </s-box>
          </s-grid-item>

          {/* Update cap */}
          {isUsage ? (
            <s-grid-item>
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="small">
                  <s-text variant="headingSm">Update Usage Cap</s-text>
                  <s-text tone="subdued" variant="bodySm">
                    Current cap:{" "}
                    <s-text variant="bodyMdMedium">{sub.plan.capFormatted}/month</s-text>.
                    Merchant must also approve on Shopify side.
                  </s-text>
                  {capFetcher.data?.success && (
                    <s-banner tone="success">{capFetcher.data.success}</s-banner>
                  )}
                  {capFetcher.data?.confirmationUrl && (
                    <s-text-field
                      label="Approval link — send this to the merchant"
                      value={capFetcher.data.confirmationUrl}
                      readOnly
                    />
                  )}
                  {capFetcher.data?.error && (
                    <s-banner tone="critical">{capFetcher.data.error}</s-banner>
                  )}
                  <s-text-field
                    type="number"
                    label="New cap (USD)"
                    min="1"
                    step="0.01"
                    placeholder="e.g. 300"
                    value={newCap}
                    onInput={(e) => setNewCap(e.target.value)}
                  />
                  <s-button
                    loading={capFetcher.state === "submitting"}
                    onClick={() => submitAction("updateCap", { newCap })}
                  >
                    Update cap
                  </s-button>
                </s-stack>
              </s-box>
            </s-grid-item>
          ) : (
            <s-grid-item>
              <s-box border="base" borderRadius="large" padding="base">
                <s-stack gap="small">
                  <s-text variant="headingSm">Usage Cap</s-text>
                  <s-text tone="subdued">
                    This plan does not have usage-based billing.
                  </s-text>
                </s-stack>
              </s-box>
            </s-grid-item>
          )}

          {/* Cancel */}
          <s-grid-item>
            <s-box border="base" borderRadius="large" padding="base">
              <s-stack gap="small">
                <s-text variant="headingSm">Cancel Subscription</s-text>
                <s-text tone="subdued" variant="bodySm">
                  Marks subscription as cancelled in DB.
                  You must also cancel via Shopify API to stop billing.
                </s-text>
                {cancelFetcher.data?.success && (
                  <s-banner tone="success">{cancelFetcher.data.success}</s-banner>
                )}
                {cancelFetcher.data?.error && (
                  <s-banner tone="critical">{cancelFetcher.data.error}</s-banner>
                )}
                <s-button
                  tone="critical"
                  variant="secondary"
                  disabled={!sub || sub.status === "CANCELLED"}
                  commandFor="cancel-confirm-modal"
                  command="--show"
                >
                  Cancel subscription
                </s-button>
              </s-stack>
            </s-box>
          </s-grid-item>
        </s-grid>
      </s-section>

      {/* ── Audit Log ────────────────────────────────────────────────────── */}
      <s-section heading="Audit Log">
        {auditLogs.length === 0 ? (
          <s-banner tone="neutral">No audit events recorded yet.</s-banner>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header>Event</s-table-header>
              <s-table-header>Source</s-table-header>
              <s-table-header>Date</s-table-header>
              <s-table-header>Details</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {auditLogs.map((log) => (
                <s-table-row key={log.id}>
                  <s-table-cell>
                    <s-text variant="bodyMdMedium">{log.event}</s-text>
                  </s-table-cell>
                  <s-table-cell>
                    <s-badge tone="neutral">{log.source}</s-badge>
                  </s-table-cell>
                  <s-table-cell>
                    <s-text tone="subdued">{fmtDate(log.createdAt)}</s-text>
                  </s-table-cell>
                  <s-table-cell>
                    <PayloadViewer payload={log.payload} />
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      {/* Cancel confirmation modal */}
      <s-modal
        id="cancel-confirm-modal"
        ref={cancelModalRef}
        heading="Cancel subscription?"
      >
        <s-stack gap="base">
          <s-text>
            Cancel subscription for <s-text variant="bodyMdMedium">{shop}</s-text>.
            This will cancel via Shopify API and update the database.
          </s-text>

          {/* Cancel type options */}
          <s-box
            border="base"
            borderRadius="large"
            padding="base"
            style={{ cursor: "pointer", background: cancelProrate ? "var(--s-color-bg-surface-selected, #fff8f0)" : undefined }}
            onClick={() => setCancelProrate(true)}
          >
            <s-stack gap="small">
              <s-stack direction="inline" gap="small" alignItems="center">
                <input type="radio" name="admin-cancel-type" checked={cancelProrate} onChange={() => setCancelProrate(true)} />
                <s-text variant="headingSm">Cancel now — partial refund</s-text>
              </s-stack>
              <s-text tone="subdued" variant="bodySm">
                Subscription ends immediately. Shopify refunds the unused portion of the billing period.
              </s-text>
              <s-badge tone="warning">Immediate</s-badge>
            </s-stack>
          </s-box>

          <s-box
            border="base"
            borderRadius="large"
            padding="base"
            style={{ cursor: "pointer", background: !cancelProrate ? "var(--s-color-bg-surface-selected, #fff8f0)" : undefined }}
            onClick={() => setCancelProrate(false)}
          >
            <s-stack gap="small">
              <s-stack direction="inline" gap="small" alignItems="center">
                <input type="radio" name="admin-cancel-type" checked={!cancelProrate} onChange={() => setCancelProrate(false)} />
                <s-text variant="headingSm">Cancel at period end — no refund</s-text>
              </s-stack>
              <s-text tone="subdued" variant="bodySm">
                Merchant keeps full access until their current billing period ends. No refund issued.
              </s-text>
              <s-badge tone="info">Access retained</s-badge>
            </s-stack>
          </s-box>

          <s-stack direction="inline" gap="small">
            <s-button
              tone="critical"
              loading={cancelFetcher.state === "submitting"}
              onClick={() => submitAction("cancelSub")}
            >
              Confirm cancel
            </s-button>
            <s-button
              variant="secondary"
              onClick={() => { if (cancelModalRef.current) cancelModalRef.current.hideOverlay(); }}
            >
              Keep subscription
            </s-button>
          </s-stack>
        </s-stack>
      </s-modal>
    </s-page>
  );
}