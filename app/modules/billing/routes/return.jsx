import { useLoaderData, useNavigate } from "react-router";
import { useEffect } from "react";
import { authenticate } from "../shopify.server.js";
import {
  getOneTimeChargeByShopifyId,
  updateOneTimeChargeStatus,
} from "../models/oneTimeCharge.server.js";
import {
  getSubscriptionByShopifyId,
  updateSubscription,
} from "../models/subscription.server.js";
import { SUBSCRIPTION_STATUS, ONE_TIME_CHARGE_STATUS } from "../index.js";
import { BILLING_ROUTES } from "../config/routes.config.js";

// ─── GraphQL: fetch AppSubscription status ────────────────────────────────────
const GET_SUBSCRIPTION_STATUS = `#graphql
  query GetAppSubscription($id: ID!) {
    node(id: $id) {
      ... on AppSubscription {
        id
        status
        name
        currentPeriodEnd
      }
    }
  }
`;

// ─── GraphQL: fetch AppPurchaseOneTime status ─────────────────────────────────
// Used for one-time (lifetime) plans — charge_id is AppPurchaseOneTime, not AppSubscription
const GET_ONE_TIME_CHARGE_STATUS = `#graphql
  query GetOneTimeCharge($id: ID!) {
    node(id: $id) {
      ... on AppPurchaseOneTime {
        id
        status
        name
      }
    }
  }
`;

// ─── Loader ───────────────────────────────────────────────────────────────────
export async function loader({ request }) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const chargeId = url.searchParams.get("charge_id");
  const type = url.searchParams.get("type"); // "one_time" for AppPurchaseOneTime

  if (!chargeId) {
    return { status: "missing", planName: null, redirectTo: BILLING_ROUTES.PRICING };
  }

  // ── One-time purchase (lifetime plan) ─────────────────────────────────────
  if (type === "one_time") {
    const shopifyChargeId = `gid://shopify/AppPurchaseOneTime/${chargeId}`;

    try {
      const res = await admin.graphql(GET_ONE_TIME_CHARGE_STATUS, {
        variables: { id: shopifyChargeId },
      });
      const json = await res.json();
      const node = json.data?.node;

      if (node?.status) {
        const status = node.status.toUpperCase(); // "ACCEPTED" | "DECLINED" | "PENDING"

        // Update DB if charge exists
        const dbCharge = await getOneTimeChargeByShopifyId(shopifyChargeId);
        if (dbCharge && dbCharge.status !== status) {
          await updateOneTimeChargeStatus(dbCharge.id, status);
        }

        return {
          status: status.toLowerCase(),
          planName: node.name ?? null,
          redirectTo:
            status === ONE_TIME_CHARGE_STATUS.ACCEPTED ? "/app" : BILLING_ROUTES.PRICING,
        };
      }
    } catch (err) {
      console.error("[billing/return] One-time charge query failed:", err.message);
    }

    // Fallback: check DB
    const dbCharge = await getOneTimeChargeByShopifyId(
      `gid://shopify/AppPurchaseOneTime/${chargeId}`
    );
    if (dbCharge) {
      const status = dbCharge.status.toLowerCase();
      return {
        status,
        planName: dbCharge.name ?? null,
        redirectTo: status === "accepted" ? "/app" : BILLING_ROUTES.PRICING,
      };
    }

    return { status: "pending", planName: null, redirectTo: BILLING_ROUTES.PRICING };
  }

  // ── Recurring / Usage / Hybrid subscription ────────────────────────────────
  const shopifySubscriptionId = `gid://shopify/AppSubscription/${chargeId}`;

  try {
    const res = await admin.graphql(GET_SUBSCRIPTION_STATUS, {
      variables: { id: shopifySubscriptionId },
    });
    const json = await res.json();
    const node = json.data?.node;

    if (node?.status) {
      const status = node.status.toLowerCase();

      // Update our DB if subscription exists
      const dbSub = await getSubscriptionByShopifyId(shopifySubscriptionId);
      if (dbSub && dbSub.status !== node.status) {
        await updateSubscription(dbSub.id, { status: node.status });
      }

      return {
        status,
        planName: node.name ?? null,
        redirectTo:
          status === "active" || status === "trial" ? "/app" : BILLING_ROUTES.PRICING,
      };
    }
  } catch (err) {
    console.error("[billing/return] Shopify query failed:", err.message);
  }

  // Fallback: check DB
  const dbSub = await getSubscriptionByShopifyId(shopifySubscriptionId);
  if (dbSub) {
    const status = dbSub.status.toLowerCase();
    return {
      status,
      planName: dbSub.plan?.name ?? null,
      redirectTo:
        status === "active" || status === "trial" ? "/app" : BILLING_ROUTES.PRICING,
    };
  }

  return { status: "pending", planName: null, redirectTo: BILLING_ROUTES.PRICING };
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function BillingReturnPage() {
  const { status, planName, redirectTo } = useLoaderData();
  const navigate = useNavigate();

  useEffect(() => {
    navigate(redirectTo);
  }, [redirectTo, navigate]);

  if (status === "declined") {
    return (
      <s-page heading="Payment declined">
        <s-section>
          <s-stack gap="base" alignItems="center">
            <s-banner tone="critical">
              {planName
                ? `Your ${planName} subscription was declined.`
                : "Your subscription was declined."}{" "}
              You can choose a different plan anytime.
            </s-banner>
          </s-stack>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Confirming payment…">
      <s-section>
        <s-stack gap="base" alignItems="center">
          <s-spinner />
          <s-paragraph>Please wait while we confirm your subscription…</s-paragraph>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return (
    <s-page heading="Something went wrong">
      <s-section>
        <s-banner tone="critical">
          Failed to confirm your subscription. Please go back and try again.
        </s-banner>
      </s-section>
    </s-page>
  );
}
