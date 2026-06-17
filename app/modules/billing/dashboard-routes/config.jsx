import { useLoaderData, useActionData, useFetcher } from "react-router";
import { useState } from "react";
import { requireBillingAdmin } from "../admin/auth.server.js";
import {
  getAllGlobalConfigs, listConfigs, setConfig, deleteConfig,
} from "../models/billingConfig.server.js";
import { CONFIG_DEFAULTS } from "../config/billingConfigDefaults.js";

const GLOBAL_KEYS = [
  { key: "grace_period_days", label: "Grace period (days)", type: "number", hint: "Days merchant retains access after payment failure." },
  { key: "allow_free_plan", label: "Allow free plan", type: "boolean", hint: "If true, merchants without a subscription can access the free tier." },
  { key: "billing_test_mode", label: "Billing test mode", type: "boolean", hint: "If true, all Shopify billing calls use test mode." },
  { key: "trial_warning_days", label: "Trial warning (days before end)", type: "number", hint: "Show a warning banner this many days before trial expires." },
  { key: "usage_warning_percent", label: "Usage warning threshold (%)", type: "number", hint: "Show a warning when usage reaches this % of cap." },
];

export async function loader({ request }) {
  await requireBillingAdmin(request);
  const [globalConfigs, allConfigs] = await Promise.all([
    getAllGlobalConfigs(),
    listConfigs(),
  ]);
  return { globalConfigs, perShopConfigs: allConfigs.filter(c => c.shop !== null) };
}

export async function action({ request }) {
  await requireBillingAdmin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "setGlobal") {
    const key = formData.get("key")?.toString();
    const raw = formData.get("value")?.toString();
    const meta = GLOBAL_KEYS.find(k => k.key === key);
    const value = meta?.type === "boolean" ? raw === "true"
      : meta?.type === "number" ? parseInt(raw, 10)
        : raw;
    await setConfig(key, value, null);
    return { success: `"${key}" updated to ${JSON.stringify(value)}.` };
  }

  if (intent === "resetGlobal") {
    await deleteConfig(formData.get("key")?.toString(), null);
    return { success: `"${formData.get("key")}" reset to default.` };
  }

  if (intent === "addPerShop") {
    const shop = formData.get("shop")?.toString().trim();
    const key = formData.get("key")?.toString().trim();
    const raw = formData.get("value")?.toString().trim();
    if (!shop || !key || !raw) return { error: "Shop, key, and value are required." };
    let value;
    try { value = JSON.parse(raw); } catch { value = raw; }
    await setConfig(key, value, shop);
    return { success: `Override set for ${shop}.` };
  }

  if (intent === "deletePerShop") {
    await deleteConfig(formData.get("key")?.toString(), formData.get("shop")?.toString());
    return { success: "Override removed." };
  }

  return { error: "Unknown intent." };
}

function GlobalKeyRow({ config, current, def, fetcher }) {
  const [value, setValue] = useState(String(current ?? def));

  return (
    <s-table-row>
      <s-table-cell>
        <s-stack gap="none">
          <s-text><strong>{config.label}</strong></s-text>
          <s-text tone="subdued" variant="bodySm">{config.hint}</s-text>
        </s-stack>
      </s-table-cell>
      <s-table-cell>
        <s-badge tone="info">{JSON.stringify(current)}</s-badge>
      </s-table-cell>
      <s-table-cell>
        <s-text tone="subdued">{JSON.stringify(def)}</s-text>
      </s-table-cell>
      <s-table-cell>
        <s-stack direction="inline" gap="small" alignItems="end">
          {config.type === "boolean" ? (
            <s-select
              label={config.label}
              labelHidden
              value={value}
              onChange={e => setValue(e.target.value)}
            >
              <s-option value="true">true</s-option>
              <s-option value="false">false</s-option>
            </s-select>
          ) : (
            <s-number-field
              label={config.label}
              labelHidden
              value={value}
              onInput={e => setValue(e.target.value)}
            />
          )}
          <s-button
            size="slim"
            onClick={() => {
              const fd = new FormData();
              fd.append("intent", "setGlobal");
              fd.append("key", config.key);
              fd.append("value", value);
              fetcher.submit(fd, { method: "POST" });
            }}
          >
            Set
          </s-button>
          <s-button
            size="slim"
            variant="secondary"
            onClick={() => {
              const fd = new FormData();
              fd.append("intent", "resetGlobal");
              fd.append("key", config.key);
              fetcher.submit(fd, { method: "POST" });
            }}
          >
            Reset
          </s-button>
        </s-stack>
      </s-table-cell>
    </s-table-row>
  );
}

export default function AdminConfig() {
  const { globalConfigs, perShopConfigs } = useLoaderData();
  const actionData = useActionData();
  const fetcher = useFetcher();

  const [shop, setShop] = useState("");
  const [key, setKey] = useState(GLOBAL_KEYS[0]?.key ?? "");
  const [value, setValue] = useState("");

  function handleAddPerShop() {
    const fd = new FormData();
    fd.append("intent", "addPerShop");
    fd.append("shop", shop);
    fd.append("key", key);
    fd.append("value", value);
    fetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-page heading="Billing Config">
      {actionData?.error && <s-banner tone="critical">{actionData.error}</s-banner>}
      {actionData?.success && <s-banner tone="success">{actionData.success}</s-banner>}
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}
      {fetcher.data?.success && <s-banner tone="success">{fetcher.data.success}</s-banner>}

      {/* Global settings */}
      <s-section heading="Global Settings">
        <s-text tone="subdued">
          These settings apply to all shops. Per-shop overrides take priority.
        </s-text>
        <s-table>
          <s-table-header-row>
            <s-table-header-cell>Setting</s-table-header-cell>
            <s-table-header-cell>Current</s-table-header-cell>
            <s-table-header-cell>Default</s-table-header-cell>
            <s-table-header-cell>Update</s-table-header-cell>
          </s-table-header-row>
          <s-table-body>
            {GLOBAL_KEYS.map(k => (
              <GlobalKeyRow
                key={k.key}
                config={k}
                current={globalConfigs[k.key]}
                def={CONFIG_DEFAULTS[k.key]}
                fetcher={fetcher}
              />
            ))}
          </s-table-body>
        </s-table>
      </s-section>

      {/* Per-shop overrides */}
      <s-section heading="Per-Shop Overrides">
        <s-text tone="subdued">
          Per-shop settings take priority over global settings for that specific shop.
        </s-text>

        <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
          <s-grid-item>
            <s-text-field
              label="Shop domain"
              placeholder="store.myshopify.com"
              value={shop}
              onInput={(e) => setShop(e.target.value)}
            />
          </s-grid-item>
          <s-grid-item>
            <s-select
              label="Key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            >
              {GLOBAL_KEYS.map(k => (
                <s-option key={k.key} value={k.key}>{k.key}</s-option>
              ))}
            </s-select>
          </s-grid-item>
          <s-grid-item>
            <s-text-field
              label="Value (JSON)"
              placeholder="e.g. 7 or true"
              value={value}
              onInput={(e) => setValue(e.target.value)}
            />
          </s-grid-item>
        </s-grid>
        <s-stack direction="inline" padding="base none none none">
          <s-button
            variant="primary"
            onClick={handleAddPerShop}
            loading={fetcher.state === "submitting"}
          >
            Add override
          </s-button>
        </s-stack>

        {perShopConfigs.length === 0 ? (
          <s-banner tone="neutral">No per-shop overrides yet.</s-banner>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header-cell>Shop</s-table-header-cell>
              <s-table-header-cell>Key</s-table-header-cell>
              <s-table-header-cell>Value</s-table-header-cell>
              <s-table-header-cell></s-table-header-cell>
            </s-table-header-row>
            <s-table-body>
              {perShopConfigs.map(c => (
                <s-table-row key={c.id}>
                  <s-table-cell>{c.shop}</s-table-cell>
                  <s-table-cell>{c.key}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone="info">{JSON.stringify(c.value)}</s-badge>
                  </s-table-cell>
                  <s-table-cell>
                    <s-button
                      tone="critical"
                      variant="secondary"
                      size="slim"
                      onClick={() => {
                        const fd = new FormData();
                        fd.append("intent", "deletePerShop");
                        fd.append("key", c.key);
                        fd.append("shop", c.shop);
                        fetcher.submit(fd, { method: "POST" });
                      }}
                    >
                      Remove
                    </s-button>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </s-page>
  );
}
