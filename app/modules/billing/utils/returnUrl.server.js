/**
 * ─── Shared Return URL Builder ────────────────────────────────────────────────
 * Every Shopify charge-creating mutation (appSubscriptionCreate,
 * appPurchaseOneTimeCreate) needs a fully-qualified admin.shopify.com return
 * URL. This is the single implementation — don't duplicate it per service.
 */

let _cachedAppHandle = null;

/**
 * @param {object} admin  Admin API client
 * @returns {Promise<string>} the app's handle, cached after first fetch
 */
export async function getAppHandle(admin) {
  if (_cachedAppHandle) return _cachedAppHandle;
  const res = await admin.graphql(`#graphql
    query { currentAppInstallation { app { handle } } }
  `);
  const json = await res.json();
  const handle = json.data?.currentAppInstallation?.app?.handle;
  if (!handle) throw new Error("Could not fetch app handle from Shopify API");
  _cachedAppHandle = handle;
  return handle;
}

/**
 * Build a fully-qualified https://admin.shopify.com/store/.../apps/<handle><path>
 * URL for use as a Shopify charge mutation's returnUrl.
 *
 * @param {object} admin  Admin API client
 * @param {string} shop   e.g. "my-store.myshopify.com"
 * @param {string} path   defaults to BILLING_ROUTES.RETURN — pass an explicit
 *                        path (e.g. with a query string) when needed
 */
export async function buildReturnUrl(admin, shop, path) {
  const handle = await getAppHandle(admin);
  const storeName = shop.replace(".myshopify.com", "");
  return `https://admin.shopify.com/store/${storeName}/apps/${handle}${path}`;
}
