/**
 * ─── Billing Admin Layout ─────────────────────────────────────────────────────
 * Hubuhu app.jsx pattern — embedded, boundary, headers.
 *
 * Auth: authenticate.admin(request) → shop domain check against BillingAdminUser.
 * If shop not in allowed list → redirect to /app.
 *
 * React Router v7: loader, NavLink, Form, Outlet, useLoaderData,
 *                  ErrorBoundary, headers
 */
import { Outlet, useLoaderData, useRouteError, NavLink, Form } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { requireBillingAdmin } from "../admin/auth.server.js";
// import { requireBillingAdmin } from "../modules/billing/admin/auth.server.js";

export async function loader({ request }) {
    const { session } = await requireBillingAdmin(request);
    // eslint-disable-next-line no-undef
    return { shop: session.shop, apiKey: process.env.SHOPIFY_API_KEY || "" };
}

const NAV = [
    { to: "/app", label: "Home" },
    { to: "/billing-dashboard/shop-list", label: "Shop List", end: true },
    { to: "/billing-dashboard/discounts", label: "Discounts" },
    { to: "/billing-dashboard/coupons", label: "Coupons" },
    { to: "/billing-dashboard/config", label: "Config" },
    { to: "/billing-dashboard/user-role", label: "Admin Users" },
    { to: "/app/plan-and-pricing", label: "Plan & Pricing" },
];

export default function BillingAdminLayout() {
    const { apiKey } = useLoaderData();

    return (
        <AppProvider embedded apiKey={apiKey}>
            <s-app-nav>
                {NAV.map(({ to, label, end }) => (
                    <NavLink key={to} to={to} end={end}>
                        {({ isActive }) => (
                            <s-link selected={isActive}>{label}</s-link>
                        )}
                    </NavLink>
                ))}
            </s-app-nav>

            <Outlet />
        </AppProvider>
    );
}

export function ErrorBoundary() {
    return boundary.error(useRouteError());
}

export const headers = (headersArgs) => {
    return boundary.headers(headersArgs);
};
