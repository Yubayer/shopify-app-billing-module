import { useLoaderData, useActionData, useFetcher } from "react-router";
import { useState, useRef, useEffect } from "react";
import { requireBillingAdmin } from "../admin/auth.server.js";
import {
  listAdminUsers,
  createAdminUsersFromList,
  deactivateAdminUser,
  reactivateAdminUser,
  deleteAdminUser,
} from "../models/adminUser.server.js";
import db from "../db.server.js";

export async function loader({ request }) {
  const { session } = await requireBillingAdmin(request);
  const [users, sessions] = await Promise.all([
    listAdminUsers(),
    // Session table has all shops that have installed the app (offline_ prefix = offline token)
    db.session.findMany({
      where: { id: { startsWith: "offline_" } },
      select: { shop: true },
      orderBy: { shop: "asc" },
    }),
  ]);

  const adminShops = new Set(users.map((u) => u.shopDomain));
  const availableShops = sessions
    .map((s) => s.shop)
    .filter((s) => s && !adminShops.has(s));

  return { users, currentShop: session.shop, availableShops };
}

export async function action({ request }) {
  const { session } = await requireBillingAdmin(request);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "addShops") {
    const raw = formData.get("shops")?.toString() ?? "";
    if (!raw.trim()) return { error: "Select at least one shop." };
    const added = await createAdminUsersFromList(raw);
    return { success: `${added.length} shop(s) added as admin.` };
  }

  if (intent === "deactivate") {
    const shop = formData.get("shopDomain")?.toString();
    if (shop === session.shop) return { error: "You cannot deactivate your own shop." };
    await deactivateAdminUser(shop);
    return { success: `${shop} deactivated.` };
  }

  if (intent === "activate") {
    await reactivateAdminUser(formData.get("shopDomain")?.toString());
    return { success: `${formData.get("shopDomain")} activated.` };
  }

  if (intent === "remove") {
    const shop = formData.get("shopDomain")?.toString();
    if (!shop) return { error: "No shop specified." };
    if (shop === session.shop) return { error: "You cannot remove your own shop." };
    await deleteAdminUser(shop);
    return { success: `${shop} removed from admin list.` };
  }

  return { error: "Unknown intent." };
}

function fmtDate(iso) {
  if (!iso) return "Never";
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default function AdminUsers() {
  const { users, currentShop, availableShops } = useLoaderData();
  const actionData = useActionData();
  const fetcher = useFetcher();
  const modalRef = useRef(null);
  const [selected, setSelected] = useState("");
  const [shopToRemove, setShopToRemove] = useState(null);

  // Close modal when remove succeeds
  const prevFetcherState = useRef(null);
  useEffect(() => {
    const wasSubmitting = prevFetcherState.current === "submitting";
    const isNowIdle = fetcher.state === "idle";
    if (wasSubmitting && isNowIdle && fetcher.data?.success) {
      setShopToRemove(null);
      // Use document querySelector as fallback if ref doesn't work
      const modal = modalRef.current ?? document.getElementById("remove-admin-modal");
      if (modal?.hideOverlay) modal.hideOverlay();
    }
    prevFetcherState.current = fetcher.state;
  }, [fetcher.state, fetcher.data]);

  function submitAction(intent, extra = {}) {
    const fd = new FormData();
    fd.append("intent", intent);
    Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
    fetcher.submit(fd, { method: "POST" });
  }

  function handleAdd() {
    if (!selected) return;
    submitAction("addShops", { shops: selected });
    setSelected("");
  }

  function openRemoveModal(shopDomain) {
    setShopToRemove(shopDomain);
    if (modalRef.current) modalRef.current.showOverlay();
  }

  function confirmRemove() {
    if (!shopToRemove) return;
    submitAction("remove", { shopDomain: shopToRemove });
    if (modalRef.current) modalRef.current.hideOverlay();
    setShopToRemove(null);
  }

  function closeModal() {
    setShopToRemove(null);
    const modal = modalRef.current ?? document.getElementById("remove-admin-modal");
    if (modal?.hideOverlay) modal.hideOverlay();
  }

  return (
    <s-page heading="Admin Users">
      {actionData?.error && <s-banner tone="critical">{actionData.error}</s-banner>}
      {actionData?.success && <s-banner tone="success">{actionData.success}</s-banner>}
      {fetcher.data?.error && <s-banner tone="critical">{fetcher.data.error}</s-banner>}
      {fetcher.data?.success && <s-banner tone="success">{fetcher.data.success}</s-banner>}

      {/* Add sub-admins */}
      <s-section heading="Add Sub-Admin Shop">
        <s-stack gap="base">
          {availableShops.length === 0 ? (
            <s-banner tone="neutral">
              All installed shops are already in the admin list.
            </s-banner>
          ) : (
            <s-select
              label="Select an installed shop"
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
            >
              <s-option value="">— Choose a shop —</s-option>
              {availableShops.map((shop) => (
                <s-option key={shop} value={shop}>{shop}</s-option>
              ))}
            </s-select>
          )}
          <s-stack direction="inline">
            <s-button
              variant="primary"
              onClick={handleAdd}
              loading={fetcher.state === "submitting"}
              disabled={!selected || undefined}
            >
              Add shop
            </s-button>
          </s-stack>
        </s-stack>
      </s-section>

      {/* All admin shops table */}
      <s-section heading="All Admin Shops">
        <s-table>
          <s-table-header-row>
            <s-table-header-cell>Shop Domain</s-table-header-cell>
            <s-table-header-cell>Role</s-table-header-cell>
            <s-table-header-cell>Status</s-table-header-cell>
            <s-table-header-cell>Last Login</s-table-header-cell>
            <s-table-header-cell>Added</s-table-header-cell>
            <s-table-header-cell>Actions</s-table-header-cell>
          </s-table-header-row>
          <s-table-body>
            {users.map((u) => (
              <s-table-row key={u.id}>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <s-text><strong>{u.shopDomain}</strong></s-text>
                    {u.shopDomain === currentShop && (
                      <s-badge tone="info">You</s-badge>
                    )}
                  </s-stack>
                </s-table-cell>
                <s-table-cell>
                  <s-badge tone={u.isDefault ? "success" : "neutral"}>
                    {u.isDefault ? "Default Admin" : "Sub-Admin"}
                  </s-badge>
                </s-table-cell>
                <s-table-cell>
                  <s-badge tone={u.isActive ? "success" : "neutral"}>
                    {u.isActive ? "Active" : "Inactive"}
                  </s-badge>
                </s-table-cell>
                <s-table-cell>
                  <s-text tone="subdued">{fmtDate(u.lastLoginAt)}</s-text>
                </s-table-cell>
                <s-table-cell>
                  <s-text tone="subdued">{fmtDate(u.createdAt)}</s-text>
                </s-table-cell>
                <s-table-cell>
                  {!u.isDefault && u.shopDomain !== currentShop ? (
                    <s-stack direction="inline" gap="small-200">
                      <s-button
                        tone={u.isActive ? "critical" : undefined}
                        variant="secondary"
                        size="slim"
                        onClick={() => submitAction(u.isActive ? "deactivate" : "activate", { shopDomain: u.shopDomain })}
                      >
                        {u.isActive ? "Deactivate" : "Activate"}
                      </s-button>
                      <s-button
                        tone="critical"
                        variant="secondary"
                        size="slim"
                        onClick={() => openRemoveModal(u.shopDomain)}
                      >
                        Remove
                      </s-button>
                    </s-stack>
                  ) : (
                    <s-text tone="subdued" variant="bodySm">—</s-text>
                  )}
                </s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>

      {/* Remove confirmation modal */}
      <s-modal id="remove-admin-modal" ref={modalRef} heading="Remove admin shop?">
        <s-stack gap="base">
          <s-text>
            Are you sure you want to remove{" "}
            <strong>{shopToRemove}</strong> from the admin list?
            They will lose all admin access immediately.
          </s-text>
          <s-banner tone="warning">
            This action cannot be undone. The shop can be re-added later if needed.
          </s-banner>
          <s-stack direction="inline" gap="small">
            <s-button
              tone="critical"
              loading={fetcher.state === "submitting"}
              onClick={confirmRemove}
            >
              Yes, remove
            </s-button>
            <s-button variant="secondary" onClick={closeModal}>
              Cancel
            </s-button>
          </s-stack>
        </s-stack>
      </s-modal>
    </s-page>
  );
}