import {
  getSubscriptionWithUsageLineItem,
} from "../models/subscription.server.js";
import {
  createUsageRecord,
  getUsageTotal,
} from "../models/usage.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { withRetry } from "../utils/retry.js";
import { toShopifyMoney } from "../utils/money.js";
import { generateIdempotencyKey } from "../utils/idempotency.js";
import {
  ShopifyUserError,
  ShopifyApiError,
  UsageNotSupportedError,
  UsageCapExceededError,
} from "../errors/billing.errors.js";
import { BILLING_EVENTS } from "../constants/billing.constants.js";

const APP_USAGE_RECORD_CREATE = `#graphql
  mutation AppUsageRecordCreate(
    $subscriptionLineItemId: ID!
    $price: MoneyInput!
    $description: String!
    $idempotencyKey: String
  ) {
    appUsageRecordCreate(
      subscriptionLineItemId: $subscriptionLineItemId
      price: $price
      description: $description
      idempotencyKey: $idempotencyKey
    ) {
      userErrors { field message }
      appUsageRecord { id }
    }
  }
`;

/**
 * Report a usage charge to Shopify and record it in DB.
 *
 * @param {{
 *   admin: import("@shopify/shopify-app-remix/server").AdminApiContext,
 *   session: import("@shopify/shopify-api").Session,
 *   priceCents: number,
 *   description: string,
 *   idempotencyKey?: string,
 * }} params
 */
export async function reportUsage({
  admin,
  session,
  priceCents,
  description,
  idempotencyKey,
}) {
  const shop = session.shop;

  // 1. Get subscription with usage line item
  const subscription = await getSubscriptionWithUsageLineItem(shop);
  if (!subscription) throw new UsageNotSupportedError(shop);

  // 2. Check remaining cap
  // Use the per-subscription snapshot, NOT plan.usageCap directly — that field
  // is shared across every merchant on the plan, so it can drift from what
  // Shopify actually enforces for THIS subscription (see effectiveUsageCap
  // doc comment in prisma/schema/billing.prisma).
  const effectiveCap = subscription.effectiveUsageCap ?? subscription.plan.usageCap;
  if (effectiveCap !== null) {
    const periodStart = subscription.currentPeriodStart ?? subscription.createdAt;
    const used = await getUsageTotal(subscription.id, periodStart);
    if (used + priceCents > effectiveCap) {
      throw new UsageCapExceededError();
    }
  }

  // 3. Find the usage line item GID from Shopify
  // The line item ID is stored in metadata or we need to query Shopify.
  // We store it on subscription.metadata.usageLineItemId after activation.
  const usageLineItemId = subscription.metadata?.usageLineItemId;
  if (!usageLineItemId) {
    throw new Error(
      "Usage line item ID not found on subscription metadata. Ensure the subscription was activated and metadata populated via the webhook handler."
    );
  }

  const key = idempotencyKey ?? generateIdempotencyKey("usage", shop);

  // 4. Report to Shopify
  const result = await withRetry(async () => {
    const res = await admin.graphql(APP_USAGE_RECORD_CREATE, {
      variables: {
        subscriptionLineItemId: usageLineItemId,
        price: toShopifyMoney(priceCents),
        description,
        idempotencyKey: key,
      },
    });
    const json = await res.json();
    if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));

    const { userErrors, appUsageRecord } = json.data.appUsageRecordCreate;
    if (userErrors?.length) throw new ShopifyUserError(userErrors);

    return appUsageRecord;
  });

  // 5. Persist
  const record = await createUsageRecord({
    subscriptionId: subscription.id,
    shopifyUsageId: result.id,
    description,
    price: priceCents,
    idempotencyKey: key,
  });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.USAGE_RECORD_CREATED,
    payload: {
      priceCents,
      description,
      shopifyUsageId: result.id,
      subscriptionId: subscription.id,
    },
    sessionId: session.id,
    subscriptionId: subscription.id,
  });

  return record;
}
