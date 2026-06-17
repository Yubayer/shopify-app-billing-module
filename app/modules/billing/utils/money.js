/**
 * ─── Money Utilities ──────────────────────────────────────────────────────────
 * All prices in DB are stored in USD cents (integer).
 * Always use these helpers — never do float arithmetic on money directly.
 */

/**
 * Convert dollars (float) to cents (integer).
 * toCents(9.99) → 999
 * @param {number} dollars
 * @returns {number}
 */
export function toCents(dollars) {
  return Math.round(dollars * 100);
}

/**
 * Convert cents (integer) to dollars (float).
 * toDollars(999) → 9.99
 * @param {number} cents
 * @returns {number}
 */
export function toDollars(cents) {
  return cents / 100;
}

/**
 * Format cents as a display string.
 * formatMoney(999, "USD") → "$9.99"
 * formatMoney(0, "USD")   → "Free"
 * @param {number} cents
 * @param {string} [currencyCode]
 * @param {string} [locale]
 * @returns {string}
 */
export function formatMoney(cents, currencyCode = "USD", locale = "en-US") {
  if (cents === 0) return "Free";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: 2,
  }).format(toDollars(cents));
}

/**
 * Convert cents to the MoneyInput shape expected by Shopify GraphQL mutations.
 * @param {number} cents
 * @param {string} [currencyCode]
 * @returns {{ amount: number, currencyCode: string }}
 */
export function toShopifyMoney(cents, currencyCode = "USD") {
  return { amount: toDollars(cents), currencyCode };
}
