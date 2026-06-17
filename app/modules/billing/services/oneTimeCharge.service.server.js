import {
  createOneTimeCharge,
  updateOneTimeChargeStatus,
  getOneTimeChargeByShopifyId,
} from "../models/oneTimeCharge.server.js";
import { writeAuditLog } from "../models/audit.server.js";
import { withRetry } from "../utils/retry.js";
import { toShopifyMoney } from "../utils/money.js";
import { generateIdempotencyKey } from "../utils/idempotency.js";
import { ShopifyUserError, ShopifyApiError } from "../errors/billing.errors.js";
import { BILLING_EVENTS } from "../constants/billing.constants.js";
import { BILLING_ROUTES } from "../config/routes.config.js";
import { buildReturnUrl } from "../utils/returnUrl.server.js";

const APP_PURCHASE_ONE_TIME_CREATE = `#graphql
  mutation AppPurchaseOneTimeCreate(
    $name: String!
    $price: MoneyInput!
    $returnUrl: URL!
    $test: Boolean
  ) {
    appPurchaseOneTimeCreate(
      name: $name
      price: $price
      returnUrl: $returnUrl
      test: $test
    ) {
      userErrors { field message }
      confirmationUrl
      appPurchaseOneTime { id createdAt }
    }
  }
`;

/**
 * Create a one-time charge.
 *
 * @param {{
 *   admin: import("@shopify/shopify-app-remix/server").AdminApiContext,
 *   session: import("@shopify/shopify-api").Session,
 *   name: string,
 *   priceCents: number,
 *   returnUrl?: string,
 *   isTest?: boolean,
 *   subscriptionId?: string,
 * }} params
 *
 * @returns {Promise<{ confirmationUrl: string, chargeId: string }>}
 */
export async function createCharge({
  admin,
  session,
  name,
  priceCents,
  returnUrl,
  isTest = false,
  subscriptionId,
}) {
  const shop = session.shop;
  const idempotencyKey = generateIdempotencyKey("one-time", shop);
  const effectiveReturnUrl = returnUrl ?? (await buildReturnUrl(admin, shop, BILLING_ROUTES.RETURN));

  const result = await withRetry(async () => {
    const res = await admin.graphql(APP_PURCHASE_ONE_TIME_CREATE, {
      variables: {
        name,
        price: toShopifyMoney(priceCents),
        returnUrl: effectiveReturnUrl,
        test: isTest || undefined,
      },
    });
    const json = await res.json();
    if (!res.ok) throw new ShopifyApiError(res.status, JSON.stringify(json));

    const { userErrors, confirmationUrl, appPurchaseOneTime } =
      json.data.appPurchaseOneTimeCreate;
    if (userErrors?.length) throw new ShopifyUserError(userErrors);

    return { confirmationUrl, appPurchaseOneTime };
  });

  const charge = await createOneTimeCharge({
    sessionId: session.id,
    shop,
    subscriptionId: subscriptionId ?? null,
    shopifyChargeId: result.appPurchaseOneTime.id,
    name,
    price: priceCents,
    returnUrl: effectiveReturnUrl,
    test: isTest,
    idempotencyKey,
  });

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.ONE_TIME_CHARGE_CREATED,
    payload: {
      name,
      priceCents,
      shopifyChargeId: result.appPurchaseOneTime.id,
      chargeId: charge.id,
    },
    sessionId: session.id,
    subscriptionId: subscriptionId ?? null,
  });

  return { confirmationUrl: result.confirmationUrl, chargeId: charge.id };
}

/**
 * Mark a one-time charge as accepted (called from return URL handler).
 * @param {{ shopifyChargeId: string, shop: string, sessionId: string }} params
 */
export async function acceptCharge({ shopifyChargeId, shop, sessionId }) {
  const charge = await getOneTimeChargeByShopifyId(shopifyChargeId);
  if (!charge) return;

  await updateOneTimeChargeStatus(charge.id, "ACCEPTED");

  await writeAuditLog({
    shop,
    event: BILLING_EVENTS.ONE_TIME_CHARGE_ACCEPTED,
    payload: { shopifyChargeId, chargeId: charge.id, name: charge.name },
    sessionId,
  });
}
