/**
 * App home page ("/app") — the first screen a merchant sees when opening
 * the app in Shopify admin.
 *
 * This used to be its own standalone copy of the "current plan" UI, which
 * drifted out of sync with modules/billing/routes/active-plan.jsx (the
 * canonical version) every time that file got fixed — that's exactly how
 * the /app/billing/... dead-route bug kept reappearing even after every
 * other reference to it was fixed elsewhere. Re-exporting eliminates the
 * duplicate entirely: there is now exactly one implementation, and fixing
 * active-plan.jsx fixes this page too, automatically, forever.
 */
export { loader, action, default } from "../modules/billing/routes/active-plan.jsx";
