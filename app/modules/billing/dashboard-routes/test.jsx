import { authenticate } from "../shopify.server";
import { useLoaderData } from "react-router";

export const loader = async ({ request }) => {
    const { session } = await authenticate.admin(request);
    return { session };
}

export default function Test() {
    const ld = useLoaderData();

    return <s-page heading="test abc">
        <s-section>
            Test page
            <pre>{JSON.stringify(ld, null, 2)}</pre>
        </s-section>
    </s-page>
}