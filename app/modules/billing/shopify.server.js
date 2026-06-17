/**
 * ─── Billing Module — Shopify client ─────────────────────────────────────────
 * Re-exports the shared Shopify app instance so billing internals don't need
 * to resolve a relative path back up to app/shopify.server.js.
 */
export { authenticate, unauthenticated, login, registerWebhooks, sessionStorage } from "../../shopify.server.js";
