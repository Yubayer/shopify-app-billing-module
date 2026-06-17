import { authenticate } from "../shopify.server";


export const action = async ({ request }) => {
    const { shop, session, admin, topic, payload } = await authenticate.webhook(request);


    console.log(`Received ${topic} webhook for ${shop}`);

    const data = {
        shopGid: `gid://shopify/Shop/${payload?.id}`,
        shopName: payload?.name,
        currencyCode: payload?.currency,
        timezone: payload?.timezone,
        ianaTimezone: payload?.iana_timezone,
        planDisplayName: payload?.plan_display_name,
        planName: payload?.plan_name,
        weightUnit: payload?.weight_unit,
        eligibleForPayments: payload?.eligible_for_payments
    }

    console.log("show update webhook data", JSON.stringify(data, null, 2))

    return new Response("OK", { status: 200 });
}
