/**
 * ─── Plan Text Utilities ──────────────────────────────────────────────────────
 * Plan description/billingNote/usageTerms/feature labels are free-text prose
 * written once in seed data — they're not computed from any field, so they
 * can't auto-update when an admin gives one merchant a custom cap override
 * that differs from the plan's standard terms. Without this, that merchant's
 * pages would keep advertising the plan's old default cap forever, right next
 * to the correct number shown elsewhere on the same page.
 *
 * rewriteCapText() does a literal find/replace of the plan's default cap
 * string (e.g. "$500") with the merchant's actual cap string (e.g. "$1,200")
 * inside a piece of prose. Callers are expected to only invoke this when a
 * custom cap is actually active — see hasCustomCap in the route loaders.
 */

/**
 * @param {string|null|undefined} text
 * @param {string} fromCapText  e.g. "$500" — the plan's default cap, no-decimal formatted
 * @param {string} toCapText    e.g. "$1,200" — the merchant's actual effective cap
 * @returns {string|null|undefined}
 */
export function rewriteCapText(text, fromCapText, toCapText) {
  if (!text || !fromCapText || !toCapText || fromCapText === toCapText) return text;
  return text.split(fromCapText).join(toCapText);
}

/**
 * Apply rewriteCapText() across every place a plan's cap can appear in prose:
 * description, billingNote, usageTerms, and each feature's label.
 *
 * @param {object} plan — must have description/billingNote/usageTerms/features
 * @param {string} fromCapText
 * @param {string} toCapText
 * @returns {object} a shallow copy of plan with rewritten text fields
 */
export function rewritePlanCapMentions(plan, fromCapText, toCapText) {
  return {
    ...plan,
    description: rewriteCapText(plan.description, fromCapText, toCapText),
    billingNote: rewriteCapText(plan.billingNote, fromCapText, toCapText),
    usageTerms: rewriteCapText(plan.usageTerms, fromCapText, toCapText),
    features: (plan.features ?? []).map((f) => ({
      ...f,
      label: rewriteCapText(f.label, fromCapText, toCapText),
    })),
  };
}
