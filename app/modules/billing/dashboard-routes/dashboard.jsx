import { redirect } from "react-router";

export const loader = async ({ request }) => {
    const url = new URL(request.url);

    if (url.searchParams.get("shop")) {
        throw redirect(`/billing-dashboard/shop-list?${url.searchParams.toString()}`);
    }

    throw redirect(`/billing-dashboard/shop-list?${url.searchParams.toString()}`);

    return null;
};

export default function Dashboard() {
    return null;
}