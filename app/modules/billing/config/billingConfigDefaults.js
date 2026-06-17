/**
 * ─── Billing Config Defaults ──────────────────────────────────────────────────
 * Shared between server and client — NO server-only imports here.
 * Imported by both billingConfig.server.js and billing-admin.config.jsx.
 */

export const CONFIG_DEFAULTS = {
  grace_period_days:     3,
  allow_free_plan:       true,
  billing_test_mode:     false,
  trial_warning_days:    2,
  usage_warning_percent: 80,
};
