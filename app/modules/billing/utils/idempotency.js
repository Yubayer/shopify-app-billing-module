import { randomUUID } from "crypto";

/**
 * ─── Idempotency Utilities ────────────────────────────────────────────────────
 * Every charge, usage record, and subscription create must carry a unique key.
 * Same key → Shopify ignores the duplicate; DB unique constraint rejects it too.
 */

/**
 * Generate a new idempotency key for a given action.
 * Format: <action>:<shop>:<uuid>
 * @param {string} action  e.g. "subscribe", "usage", "one-time"
 * @param {string} shop    e.g. "my-store.myshopify.com"
 * @returns {string}
 */
export function generateIdempotencyKey(action, shop) {
  return `${action}:${shop}:${randomUUID()}`;
}

/**
 * Generate a deterministic idempotency key (same inputs → same key).
 * Use this when retrying the exact same logical operation so Shopify
 * deduplicates it server-side.
 * @param  {...string} parts
 * @returns {string}
 */
export function deterministicKey(...parts) {
  return parts.join(":");
}
