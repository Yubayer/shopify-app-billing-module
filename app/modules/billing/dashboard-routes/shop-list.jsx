import { useLoaderData, useSearchParams, Link } from "react-router";
import { requireBillingAdmin } from "../admin/auth.server.js";
import db from "../db.server.js";

export async function loader({ request }) {
  await requireBillingAdmin(request);

  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "ALL";
  const search = url.searchParams.get("q")?.toLowerCase() ?? "";

  const where = {
    ...(status !== "ALL" ? { status } : {}),
    ...(search ? { shop: { contains: search } } : {}),
  };

  const subscriptions = await db.billingSubscription.findMany({
    where,
    include: { plan: true },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });

  const shopMap = new Map();
  for (const sub of subscriptions) {
    if (!shopMap.has(sub.shop)) shopMap.set(sub.shop, sub);
  }

  const rows = Array.from(shopMap.values()).map((sub) => ({
    shop: sub.shop,
    planName: sub.plan?.name ?? "—",
    planType: sub.plan?.metadata?.type ?? "recurring",
    status: sub.status,
    price: sub.price,
    trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
    currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
    updatedAt: sub.updatedAt.toISOString(),
  }));

  const counts = {
    total: rows.length,
    active: rows.filter(r => r.status === "ACTIVE").length,
    trial: rows.filter(r => r.status === "TRIAL").length,
    frozen: rows.filter(r => ["FROZEN", "PAUSED"].includes(r.status)).length,
  };

  return {
    rows, counts, status, search,
    STATUS_OPTIONS: ["ALL", "ACTIVE", "TRIAL", "FROZEN", "PAUSED", "CANCELLED", "EXPIRED", "PENDING"],
  };
}

function statusTone(s) {
  return {
    ACTIVE: "success", TRIAL: "info", FROZEN: "warning", PAUSED: "warning",
    CANCELLED: "critical", EXPIRED: "critical", PENDING: "neutral"
  }[s] ?? "neutral";
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });
}

export default function AdminShopsList() {
  const { rows, counts, STATUS_OPTIONS, status, search } = useLoaderData();
  const [, setSearchParams] = useSearchParams();

  return (
    <s-page heading="Billing Admin — Shops">
      <s-section>
        <s-grid gridTemplateColumns="1fr 1fr 1fr 1fr" gap="base">
          {[
            { label: "Total shops", value: counts.total },
            { label: "Active", value: counts.active },
            { label: "Trial", value: counts.trial },
            { label: "Frozen/Paused", value: counts.frozen },
          ].map(({ label, value }) => (
            <s-grid-item>
              <s-box key={label} border="base" borderRadius="large" padding="base">
                <s-stack gap="small-200">
                  <s-text variant="headingXl">{value}</s-text>
                  <s-text tone="subdued">{label}</s-text>
                </s-stack>
              </s-box>
            </s-grid-item>
          ))}
        </s-grid>
      </s-section>

      <s-section>
        <s-table>
          <s-stack slot="filters" direction="inline" gap="base" alignItems="center">
            <s-search-field
              label="Search"
              labelHidden
              placeholder="Search shop domain…"
              value={search}
              onInput={e => setSearchParams(p => { p.set("q", e.target.value); return p; })}
            />
            <s-select
              label="Status"
              labelHidden
              value={status}
              onChange={e => setSearchParams(p => { p.set("status", e.target.value); return p; })}
            >
              {STATUS_OPTIONS.map(s => (
                <s-option key={s} value={s}>{s}</s-option>
              ))}
            </s-select>
          </s-stack>

          <s-table-header-row>
            <s-table-header-cell>Shop</s-table-header-cell>
            <s-table-header-cell>Plan</s-table-header-cell>
            <s-table-header-cell>Status</s-table-header-cell>
            <s-table-header-cell>Price</s-table-header-cell>
            <s-table-header-cell>Trial ends</s-table-header-cell>
            <s-table-header-cell>Period end</s-table-header-cell>
            <s-table-header-cell>Updated</s-table-header-cell>
            <s-table-header-cell></s-table-header-cell>
          </s-table-header-row>

          <s-table-body>
            {rows.length === 0 && (
              <s-table-row>
                <s-table-cell>
                  <s-text tone="subdued">No shops found.</s-text>
                </s-table-cell>
              </s-table-row>
            )}
            {rows.map(r => (
              <s-table-row key={r.shop}>
                <s-table-cell>
                  <s-stack gap="none">
                    <s-text><strong>{r.shop}</strong></s-text>
                    <s-text tone="subdued" variant="bodySm">{r.planType}</s-text>
                  </s-stack>
                </s-table-cell>
                <s-table-cell>{r.planName}</s-table-cell>
                <s-table-cell>
                  <s-badge tone={statusTone(r.status)}>{r.status}</s-badge>
                </s-table-cell>
                <s-table-cell>${(r.price / 100).toFixed(2)}</s-table-cell>
                <s-table-cell>
                  {r.status === "TRIAL"
                    ? <s-text tone="caution"><strong>{fmtDate(r.trialEndsAt)}</strong></s-text>
                    : fmtDate(r.trialEndsAt)}
                </s-table-cell>
                <s-table-cell>{fmtDate(r.currentPeriodEnd)}</s-table-cell>
                <s-table-cell>
                  <s-text tone="subdued">{fmtDate(r.updatedAt)}</s-text>
                </s-table-cell>
                <s-table-cell>
                  <Link to={`/billing-dashboard/shop-list/${encodeURIComponent(r.shop)}`}>
                    <s-button variant="secondary" size="slim">Manage →</s-button>
                  </Link>
                </s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>
    </s-page>
  );
}
