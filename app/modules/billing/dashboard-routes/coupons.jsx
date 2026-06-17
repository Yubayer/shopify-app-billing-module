import { useLoaderData, useActionData, useFetcher } from "react-router";
import { useState } from "react";
import { requireBillingAdmin } from "../admin/auth.server.js";
import db from "../db.server.js";

export async function loader({ request }) {
  await requireBillingAdmin(request);
  const coupons = await db.billingCoupon.findMany({
    include: { _count: { select: { redemptions: true } } },
    orderBy: { createdAt: "desc" },
  });
  return {
    coupons: coupons.map(c => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
      startsAt: c.startsAt?.toISOString() ?? null,
      expiresAt: c.expiresAt?.toISOString() ?? null,
      redemptionCount: c._count.redemptions,
    })),
  };
}

export async function action({ request }) {
  await requireBillingAdmin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "create") {
    const code = formData.get("code")?.toString().toUpperCase().trim();
    const percentage = parseFloat(formData.get("percentage") ?? "0");
    const maxR = formData.get("maxRedemptions")?.toString().trim();
    const durLimit = formData.get("durationLimitInIntervals")?.toString().trim();
    const startsAt = formData.get("startsAt")?.toString().trim();
    const expiresAt = formData.get("expiresAt")?.toString().trim();

    if (!code) return { error: "Coupon code is required." };
    if (!percentage || percentage <= 0 || percentage > 100) return { error: "Percentage must be 1–100." };

    const existing = await db.billingCoupon.findUnique({ where: { code } });
    if (existing) return { error: `Code "${code}" already exists.` };

    await db.billingCoupon.create({
      data: {
        code,
        percentage,
        durationLimitInIntervals: durLimit ? parseInt(durLimit, 10) : null,
        maxRedemptions: maxR ? parseInt(maxR, 10) : null,
        isActive: true,
        startsAt: startsAt ? new Date(startsAt) : null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
      },
    });
    return { success: `Coupon "${code}" created.` };
  }

  if (intent === "deactivate") {
    await db.billingCoupon.update({
      where: { id: formData.get("id")?.toString() },
      data: { isActive: false },
    });
    return { success: "Coupon deactivated." };
  }

  if (intent === "activate") {
    await db.billingCoupon.update({
      where: { id: formData.get("id")?.toString() },
      data: { isActive: true },
    });
    return { success: "Coupon activated." };
  }

  return { error: "Unknown intent." };
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });
}

export default function AdminCoupons() {
  const { coupons } = useLoaderData();
  const actionData = useActionData();
  const fetcher = useFetcher();

  const [code, setCode] = useState("");
  const [percentage, setPercentage] = useState("");
  const [maxR, setMaxR] = useState("");
  const [durLimit, setDurLimit] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  function handleCreate() {
    const fd = new FormData();
    fd.append("intent", "create");
    fd.append("code", code);
    fd.append("percentage", percentage);
    fd.append("maxRedemptions", maxR);
    fd.append("durationLimitInIntervals", durLimit);
    fd.append("startsAt", startsAt);
    fd.append("expiresAt", expiresAt);
    fetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-page heading="Coupons">
      {actionData?.error && <s-banner tone="critical">{actionData.error}</s-banner>}
      {actionData?.success && <s-banner tone="success">{actionData.success}</s-banner>}
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}
      {fetcher.data?.success && <s-banner tone="success">{fetcher.data.success}</s-banner>}

      <s-section heading="Create Coupon">
        <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
          <s-grid-item>
            <s-text-field
              label="Code * (auto-uppercased)"
              placeholder="e.g. LAUNCH20"
              value={code}
              onInput={(e) => setCode(e.target.value.toUpperCase())}
            />
          </s-grid-item>
          <s-grid-item>
            <s-number-field
              label="Discount % *"
              min="1"
              max="100"
              step="0.1"
              placeholder="e.g. 20"
              value={percentage}
              onInput={(e) => setPercentage(e.target.value)}
            />
          </s-grid-item>
          <s-grid-item>
            <s-number-field
              label="Max redemptions (blank = unlimited)"
              min="1"
              placeholder="e.g. 100"
              value={maxR}
              onInput={(e) => setMaxR(e.target.value)}
            />
          </s-grid-item>
          <s-grid-item>
            <s-number-field
              label="Duration limit (cycles, blank = forever)"
              min="1"
              placeholder="e.g. 3"
              value={durLimit}
              onInput={(e) => setDurLimit(e.target.value)}
            />
          </s-grid-item>
          <s-grid-item>
            <s-date-field
              label="Active from (optional)"
              value={startsAt}
              onInput={(e) => setStartsAt(e.target.value)}
            />
          </s-grid-item>
          <s-grid-item>
            <s-date-field
              label="Expires at (optional)"
              value={expiresAt}
              onInput={(e) => setExpiresAt(e.target.value)}
            />
          </s-grid-item>
        </s-grid>
        <s-stack direction="inline" padding="base none none none">
          <s-button
            variant="primary"
            onClick={handleCreate}
            loading={fetcher.state === "submitting"}
          >
            Create coupon
          </s-button>
        </s-stack>
      </s-section>

      <s-section heading="All Coupons">
        <s-table>
          <s-table-header-row>
            <s-table-header-cell>Code</s-table-header-cell>
            <s-table-header-cell>%</s-table-header-cell>
            <s-table-header-cell>Used / Max</s-table-header-cell>
            <s-table-header-cell>Cycles</s-table-header-cell>
            <s-table-header-cell>Starts</s-table-header-cell>
            <s-table-header-cell>Expires</s-table-header-cell>
            <s-table-header-cell>Status</s-table-header-cell>
            <s-table-header-cell></s-table-header-cell>
          </s-table-header-row>
          <s-table-body>
            {coupons.length === 0 && (
              <s-table-row>
                <s-table-cell>
                  <s-text tone="subdued">No coupons yet.</s-text>
                </s-table-cell>
              </s-table-row>
            )}
            {coupons.map(c => {
              const isExpired = c.expiresAt && new Date(c.expiresAt) < new Date();
              const isFull = c.maxRedemptions && c.redemptionCount >= c.maxRedemptions;
              const isActive = c.isActive && !isExpired && !isFull;
              return (
                <s-table-row key={c.id}>
                  <s-table-cell>
                    <s-text variant="bodyMdMedium">{c.code}</s-text>
                  </s-table-cell>
                  <s-table-cell>{c.percentage}%</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                      <s-text>{c.redemptionCount} / {c.maxRedemptions ?? "∞"}</s-text>
                      {isFull && <s-badge tone="critical">Full</s-badge>}
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>{c.durationLimitInIntervals ?? "Forever"}</s-table-cell>
                  <s-table-cell>{fmtDate(c.startsAt)}</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                      <s-text>{fmtDate(c.expiresAt)}</s-text>
                      {isExpired && <s-badge tone="critical">Expired</s-badge>}
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>
                    <s-badge tone={isActive ? "success" : "neutral"}>
                      {isActive ? "Active" : "Inactive"}
                    </s-badge>
                  </s-table-cell>
                  <s-table-cell>
                    <s-button
                      tone={c.isActive ? "critical" : undefined}
                      variant="secondary"
                      size="slim"
                      onClick={() => {
                        const fd = new FormData();
                        fd.append("intent", c.isActive ? "deactivate" : "activate");
                        fd.append("id", c.id);
                        fetcher.submit(fd, { method: "POST" });
                      }}
                    >
                      {c.isActive ? "Deactivate" : "Activate"}
                    </s-button>
                  </s-table-cell>
                </s-table-row>
              );
            })}
          </s-table-body>
        </s-table>
      </s-section>
    </s-page>
  );
}
