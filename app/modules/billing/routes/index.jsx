import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
    await authenticate.admin(request);
    // eslint-disable-next-line no-undef
    return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

export default function App() {
    const { apiKey } = useLoaderData();

    return (
        <AppProvider embedded apiKey={apiKey}>
            {/* Top nav — shows in Shopify embedded app header */}
            <s-app-nav>
                <s-link href="/app">Home</s-link>
                <s-link href="/app/plan-and-pricing">Plan & Pricing</s-link>
                <s-link href="/app/plan-and-pricing/active">Active Plan</s-link>
                <s-link href="/billing-dashboard">Billing Dashboard</s-link>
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
