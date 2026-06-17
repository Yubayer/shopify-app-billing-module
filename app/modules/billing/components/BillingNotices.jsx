import { useFetcher } from "react-router";

/**
 * ─── Billing Notices ──────────────────────────────────────────────────────────
 * Renders a subscription's dismissible notice banners (see
 * addSubscriptionNotice / dismissSubscriptionNotice in
 * models/subscription.server.js). Generic — not tied to one notice type, so
 * any future notification (cap update pending, trial extended, etc.) reuses
 * this same component.
 *
 * Requires the host route's action() to handle:
 *   intent === "dismissNotice"  →  dismissSubscriptionNotice(subscriptionId, noticeId)
 *
 * Submits via useFetcher() with no explicit action path, so it always posts
 * to whichever route renders this component.
 *
 * Action URLs (e.g. a Shopify confirmationUrl) are opened with
 * window.open(url, "_top") rather than href — confirmationUrl pages need to
 * escape the embedded admin iframe, which plain href navigation won't do.
 *
 * @param {{ notices: Array<{
 *   id: string,
 *   tone?: "info"|"warning"|"success"|"critical",
 *   message: string,
 *   actionUrl?: string,
 *   actionLabel?: string,
 * }> }} props
 */
export function BillingNotices({ notices }) {
  const fetcher = useFetcher();

  if (!notices || notices.length === 0) return null;

  function dismiss(noticeId) {
    const fd = new FormData();
    fd.append("intent", "dismissNotice");
    fd.append("noticeId", noticeId);
    fetcher.submit(fd, { method: "POST" });
  }

  return (
    <s-stack gap="small">
      {notices.map((notice) => (
        <s-banner key={notice.id} tone={notice.tone ?? "info"}>
          <s-stack direction="inline" gap="small" alignItems="center" justifyContent="space-between">
            <s-text>{notice.message}</s-text>
            <s-stack direction="inline" gap="small-200">
              {notice.actionUrl && (
                <s-button
                  variant="secondary"
                  size="slim"
                  onClick={() => window.open(notice.actionUrl, "_top")}
                >
                  {notice.actionLabel ?? "View"}
                </s-button>
              )}
              <s-button
                variant="tertiary"
                size="slim"
                loading={fetcher.state === "submitting"}
                onClick={() => dismiss(notice.id)}
              >
                Dismiss
              </s-button>
            </s-stack>
          </s-stack>
        </s-banner>
      ))}
    </s-stack>
  );
}
