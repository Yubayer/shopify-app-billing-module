import { useLoaderData, useActionData, useFetcher } from "react-router";
import { useState } from "react";
import { requireBillingAdmin } from "../admin/auth.server.js";
import db from "../db.server.js";

export async function loader({ request }) {
  await requireBillingAdmin(request);
  const [discounts, plans] = await Promise.all([
    db.billingDiscount.findMany({
      include: { plan: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.billingPlan.findMany({
      where: { isActive: true },
      select: { id: true, name: true, metadata: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);
  return {
    discounts: discounts.map(d => ({
      ...d,
      createdAt: d.createdAt.toISOString(),
      startsAt: d.startsAt?.toISOString() ?? null,
      expiresAt: d.expiresAt?.toISOString() ?? null,
    })),
    plans,
  };
}

export async function action({ request }) {
  await requireBillingAdmin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "create") {
    const planId = formData.get("planId")?.toString().trim();
    const percentage = parseFloat(formData.get("percentage") ?? "0");
    const type = formData.get("type")?.toString() || "FOREVER";
    const durLimit = formData.get("durationLimitInIntervals")?.toString().trim();
    const startsAt = formData.get("startsAt")?.toString().trim();
    const expiresAt = formData.get("expiresAt")?.toString().trim();

    if (!planId) return { error: "Plan is required." };
    if (!percentage || percentage <= 0 || percentage > 100) return { error: "Percentage must be between 1 and 100." };

    // A plan should only have ONE active discount at a time — getActiveDiscount()
    // only ever reads the most-recently-created active one, so leaving older
    // discounts marked Active is misleading (the dashboard would show several
    // "Active" rows for one plan even though only the newest actually applies).
    await db.billingDiscount.updateMany({
      where: { planId, isActive: true },
      data: { isActive: false },
    });

    await db.billingDiscount.create({
      data: {
        planId,
        type,
        percentage,
        durationLimitInIntervals: durLimit ? parseInt(durLimit, 10) : null,
        isActive: true,
        startsAt: startsAt ? new Date(startsAt) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    });
    return { success: "Discount created successfully." };
  }

  if (intent === "deactivate") {
    await db.billingDiscount.update({
      where: { id: formData.get("id")?.toString() },
      data: { isActive: false },
    });
    return { success: "Discount deactivated." };
  }

  if (intent === "activate") {
    const id = formData.get("id")?.toString();
    const target = await db.billingDiscount.findUnique({ where: { id } });
    if (!target) return { error: "Discount not found." };

    // Same single-active-discount-per-plan invariant as "create" above.
    await db.billingDiscount.updateMany({
      where: { planId: target.planId, isActive: true, id: { not: id } },
      data: { isActive: false },
    });
    await db.billingDiscount.update({ where: { id }, data: { isActive: true } });
    return { success: "Discount activated." };
  }

  return { error: "Unknown intent." };
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });
}

export default function AdminDiscounts() {
  const { discounts, plans } = useLoaderData();
  const actionData = useActionData();
  const fetcher = useFetcher();

  const [planId, setPlanId] = useState("");
  const [percentage, setPercentage] = useState("");
  const [type, setType] = useState("FOREVER");
  const [durLimit, setDurLimit] = useState("");
  const [startsAt, setStartsAt] = useState(""); // YYYY-MM-DD
  const [expiresAt, setExpiresAt] = useState(""); // YYYY-MM-DD

  function handleCreate() {
    if (!planId) return;
    const fd = new FormData();
    fd.append("intent", "create");
    fd.append("planId", planId);
    fd.append("percentage", percentage);
    fd.append("type", type);
    fd.append("durationLimitInIntervals", durLimit);
    fd.append("startsAt", startsAt);
    fd.append("expiresAt", expiresAt);
    fetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-page heading="Discounts">
      {actionData?.error && <s-banner tone="critical">{actionData.error}</s-banner>}
      {actionData?.success && <s-banner tone="success">{actionData.success}</s-banner>}
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}
      {fetcher.data?.success && <s-banner tone="success">{fetcher.data.success}</s-banner>}

      <s-section heading="Create Discount">
        <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
          <s-grid-item>
            <s-select
              label="Plan *"
              value={planId}
              onChange={e => setPlanId(e.target.value)}
            >
              <s-option value="">Select plan…</s-option>
              {plans.map(p => (
                <s-option key={p.id} value={p.id}>
                  {p.name} ({p.metadata?.type ?? "recurring"})
                </s-option>
              ))}
            </s-select>
          </s-grid-item>

          <s-grid-item>
            <s-number-field
              label="Percentage (%) *"
              min="1"
              max="100"
              step="0.1"
              placeholder="e.g. 20"
              value={percentage}
              onInput={e => setPercentage(e.target.value)}
            />
          </s-grid-item>

          <s-grid-item>
            <s-select
              label="Type"
              value={type}
              onChange={e => setType(e.target.value)}
            >
              <s-option value="FOREVER">Forever</s-option>
              <s-option value="LIMITED">Limited cycles</s-option>
            </s-select>
          </s-grid-item>

          <s-grid-item>
            <s-number-field
              label="Duration limit (billing cycles)"
              min="1"
              placeholder="Blank = forever"
              value={durLimit}
              onInput={e => setDurLimit(e.target.value)}
            />
          </s-grid-item>

          <s-grid-item>
            <s-date-field
              label="Starts at (optional)"
              value={startsAt}
              onInput={e => setStartsAt(e.target.value)}
            />
          </s-grid-item>

          <s-grid-item>
            <s-date-field
              label="Expires at (optional)"
              value={expiresAt}
              onInput={e => setExpiresAt(e.target.value)}
            />
          </s-grid-item>
        </s-grid>

        <s-stack direction="inline" padding="base none none none">
          <s-button
            variant="primary"
            onClick={handleCreate}
            loading={fetcher.state === "submitting"}
            disabled={!planId || !percentage}
          >
            Create discount
          </s-button>
        </s-stack>
      </s-section>

      <s-section heading="All Discounts">
        <s-table>
          <s-table-header-row>
            <s-table-header>Plan</s-table-header>
            <s-table-header>%</s-table-header>
            <s-table-header>Type</s-table-header>
            <s-table-header>Cycles</s-table-header>
            <s-table-header>Starts</s-table-header>
            <s-table-header>Expires</s-table-header>
            <s-table-header>Status</s-table-header>
            <s-table-header></s-table-header>
          </s-table-header-row>
          <s-table-body>
            {discounts.length === 0 && (
              <s-table-row>
                <s-table-cell>
                  <s-text tone="subdued">No discounts yet.</s-text>
                </s-table-cell>
              </s-table-row>
            )}
            {discounts.map(d => (
              <s-table-row key={d.id}>
                <s-table-cell>{d.plan.name}</s-table-cell>
                <s-table-cell><strong>{d.percentage}%</strong></s-table-cell>
                <s-table-cell>{d.type}</s-table-cell>
                <s-table-cell>{d.durationLimitInIntervals ?? "Forever"}</s-table-cell>
                <s-table-cell>{fmtDate(d.startsAt)}</s-table-cell>
                <s-table-cell>{fmtDate(d.expiresAt)}</s-table-cell>
                <s-table-cell>
                  <s-badge tone={d.isActive ? "success" : "neutral"}>
                    {d.isActive ? "Active" : "Inactive"}
                  </s-badge>
                </s-table-cell>
                <s-table-cell>
                  <s-button
                    tone={d.isActive ? "critical" : undefined}
                    variant="secondary"
                    size="slim"
                    onClick={() => {
                      const fd = new FormData();
                      fd.append("intent", d.isActive ? "deactivate" : "activate");
                      fd.append("id", d.id);
                      fetcher.submit(fd, { method: "POST" });
                    }}
                  >
                    {d.isActive ? "Deactivate" : "Activate"}
                  </s-button>
                </s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>
    </s-page>
  );
}
