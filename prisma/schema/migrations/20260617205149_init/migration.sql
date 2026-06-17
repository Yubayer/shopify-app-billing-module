-- CreateTable
CREATE TABLE "BillingInstallation" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uninstalledAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "BillingInstallation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingPlan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "interval" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "trialDays" INTEGER NOT NULL DEFAULT 0,
    "usageCapped" BOOLEAN NOT NULL DEFAULT false,
    "usageCap" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingSubscription" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "shopifySubscriptionId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "interval" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "gracePeriodEndsAt" TIMESTAMP(3),
    "dunningStartedAt" TIMESTAMP(3),
    "test" BOOLEAN NOT NULL DEFAULT false,
    "idempotencyKey" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "pendingCapAmount" INTEGER,
    "pendingCapUpdatedAt" TIMESTAMP(3),
    "effectiveUsageCap" INTEGER,

    CONSTRAINT "BillingSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingUsageRecord" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "shopifyUsageId" TEXT,
    "description" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingUsageRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingOneTimeCharge" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "shopifyChargeId" TEXT,
    "name" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "returnUrl" TEXT NOT NULL,
    "test" BOOLEAN NOT NULL DEFAULT false,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingOneTimeCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingDiscount" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "durationLimitInIntervals" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingDiscount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingCoupon" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "percentage" DOUBLE PRECISION NOT NULL,
    "durationLimitInIntervals" INTEGER,
    "maxRedemptions" INTEGER,
    "redemptionCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingCoupon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingCouponRedemption" (
    "id" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingCouponRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingWebhookLog" (
    "id" TEXT NOT NULL,
    "shopifyId" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingWebhookLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingAuditLog" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT,
    "shop" TEXT NOT NULL,
    "subscriptionId" TEXT,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'app',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingGdprRequest" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingGdprRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingAdminUser" (
    "id" TEXT NOT NULL,
    "shopDomain" TEXT NOT NULL DEFAULT 'admin.myshopify.com',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingAdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingConfig" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "shop" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "scope" TEXT,
    "expires" TIMESTAMP(3),
    "accessToken" TEXT NOT NULL,
    "userId" BIGINT,
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "accountOwner" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT,
    "collaborator" BOOLEAN DEFAULT false,
    "emailVerified" BOOLEAN DEFAULT false,
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillingInstallation_shop_key" ON "BillingInstallation"("shop");

-- CreateIndex
CREATE INDEX "BillingInstallation_shop_idx" ON "BillingInstallation"("shop");

-- CreateIndex
CREATE INDEX "BillingInstallation_isActive_idx" ON "BillingInstallation"("isActive");

-- CreateIndex
CREATE INDEX "BillingPlan_isActive_idx" ON "BillingPlan"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "BillingSubscription_shopifySubscriptionId_key" ON "BillingSubscription"("shopifySubscriptionId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingSubscription_idempotencyKey_key" ON "BillingSubscription"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BillingSubscription_shop_idx" ON "BillingSubscription"("shop");

-- CreateIndex
CREATE INDEX "BillingSubscription_status_idx" ON "BillingSubscription"("status");

-- CreateIndex
CREATE INDEX "BillingSubscription_shopifySubscriptionId_idx" ON "BillingSubscription"("shopifySubscriptionId");

-- CreateIndex
CREATE INDEX "BillingSubscription_shop_status_idx" ON "BillingSubscription"("shop", "status");

-- CreateIndex
CREATE INDEX "BillingSubscription_sessionId_idx" ON "BillingSubscription"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingUsageRecord_shopifyUsageId_key" ON "BillingUsageRecord"("shopifyUsageId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingUsageRecord_idempotencyKey_key" ON "BillingUsageRecord"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BillingUsageRecord_subscriptionId_idx" ON "BillingUsageRecord"("subscriptionId");

-- CreateIndex
CREATE INDEX "BillingUsageRecord_idempotencyKey_idx" ON "BillingUsageRecord"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "BillingOneTimeCharge_shopifyChargeId_key" ON "BillingOneTimeCharge"("shopifyChargeId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingOneTimeCharge_idempotencyKey_key" ON "BillingOneTimeCharge"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BillingOneTimeCharge_shop_idx" ON "BillingOneTimeCharge"("shop");

-- CreateIndex
CREATE INDEX "BillingOneTimeCharge_sessionId_idx" ON "BillingOneTimeCharge"("sessionId");

-- CreateIndex
CREATE INDEX "BillingOneTimeCharge_idempotencyKey_idx" ON "BillingOneTimeCharge"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BillingDiscount_planId_idx" ON "BillingDiscount"("planId");

-- CreateIndex
CREATE INDEX "BillingDiscount_isActive_idx" ON "BillingDiscount"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "BillingCoupon_code_key" ON "BillingCoupon"("code");

-- CreateIndex
CREATE INDEX "BillingCoupon_code_idx" ON "BillingCoupon"("code");

-- CreateIndex
CREATE INDEX "BillingCoupon_isActive_idx" ON "BillingCoupon"("isActive");

-- CreateIndex
CREATE INDEX "BillingCouponRedemption_shop_idx" ON "BillingCouponRedemption"("shop");

-- CreateIndex
CREATE INDEX "BillingCouponRedemption_couponId_idx" ON "BillingCouponRedemption"("couponId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingCouponRedemption_couponId_shop_key" ON "BillingCouponRedemption"("couponId", "shop");

-- CreateIndex
CREATE UNIQUE INDEX "BillingWebhookLog_shopifyId_key" ON "BillingWebhookLog"("shopifyId");

-- CreateIndex
CREATE INDEX "BillingWebhookLog_shop_idx" ON "BillingWebhookLog"("shop");

-- CreateIndex
CREATE INDEX "BillingAuditLog_shop_idx" ON "BillingAuditLog"("shop");

-- CreateIndex
CREATE INDEX "BillingAuditLog_sessionId_idx" ON "BillingAuditLog"("sessionId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_subscriptionId_idx" ON "BillingAuditLog"("subscriptionId");

-- CreateIndex
CREATE INDEX "BillingAuditLog_event_idx" ON "BillingAuditLog"("event");

-- CreateIndex
CREATE INDEX "BillingAuditLog_createdAt_idx" ON "BillingAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "BillingGdprRequest_shop_idx" ON "BillingGdprRequest"("shop");

-- CreateIndex
CREATE INDEX "BillingGdprRequest_type_idx" ON "BillingGdprRequest"("type");

-- CreateIndex
CREATE INDEX "BillingGdprRequest_status_idx" ON "BillingGdprRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "BillingAdminUser_shopDomain_key" ON "BillingAdminUser"("shopDomain");

-- CreateIndex
CREATE INDEX "BillingAdminUser_shopDomain_idx" ON "BillingAdminUser"("shopDomain");

-- CreateIndex
CREATE INDEX "BillingAdminUser_isActive_idx" ON "BillingAdminUser"("isActive");

-- CreateIndex
CREATE INDEX "BillingConfig_shop_idx" ON "BillingConfig"("shop");

-- CreateIndex
CREATE INDEX "BillingConfig_key_idx" ON "BillingConfig"("key");

-- CreateIndex
CREATE UNIQUE INDEX "BillingConfig_key_shop_key" ON "BillingConfig"("key", "shop");

-- AddForeignKey
ALTER TABLE "BillingSubscription" ADD CONSTRAINT "BillingSubscription_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingSubscription" ADD CONSTRAINT "BillingSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BillingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingUsageRecord" ADD CONSTRAINT "BillingUsageRecord_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "BillingSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingOneTimeCharge" ADD CONSTRAINT "BillingOneTimeCharge_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingOneTimeCharge" ADD CONSTRAINT "BillingOneTimeCharge_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "BillingSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingDiscount" ADD CONSTRAINT "BillingDiscount_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BillingPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingCouponRedemption" ADD CONSTRAINT "BillingCouponRedemption_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "BillingCoupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingAuditLog" ADD CONSTRAINT "BillingAuditLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingAuditLog" ADD CONSTRAINT "BillingAuditLog_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "BillingSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;
