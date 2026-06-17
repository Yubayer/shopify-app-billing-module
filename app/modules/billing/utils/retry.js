import { RETRY_CONFIG } from "../constants/billing.constants.js";
import { RateLimitError, ShopifyApiError } from "../errors/billing.errors.js";

/**
 * ─── Retry with Exponential Backoff + Jitter ──────────────────────────────────
 * Wraps any async function and retries on transient Shopify API failures.
 *
 * Retryable: 429, 500, 502, 503, 504
 * Not retryable: 400, 401, 403, 404 (logic errors — fix the code)
 *
 * @template T
 * @param {() => Promise<T>} fn
 * @param {Partial<typeof RETRY_CONFIG>} [config]
 * @returns {Promise<T>}
 */
export async function withRetry(fn, config = {}) {
  const { maxAttempts, baseDelayMs, maxDelayMs, retryableHttpCodes } = {
    ...RETRY_CONFIG,
    ...config,
  };

  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;

      const isRetryable =
        (err instanceof ShopifyApiError &&
          retryableHttpCodes.has(err.status)) ||
        err instanceof RateLimitError;

      if (!isRetryable || attempt === maxAttempts) {
        throw err;
      }

      const exponential = baseDelayMs * Math.pow(2, attempt - 1);
      const jitter = Math.random() * baseDelayMs;
      const delay = Math.min(exponential + jitter, maxDelayMs);

      await sleep(delay);
    }
  }

  throw lastError;
}

/** @param {number} ms */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
