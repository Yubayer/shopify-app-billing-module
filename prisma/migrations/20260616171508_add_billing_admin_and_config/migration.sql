-- CreateTable
CREATE TABLE "BillingAdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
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

-- CreateIndex
CREATE UNIQUE INDEX "BillingAdminUser_email_key" ON "BillingAdminUser"("email");

-- CreateIndex
CREATE INDEX "BillingAdminUser_email_idx" ON "BillingAdminUser"("email");

-- CreateIndex
CREATE INDEX "BillingAdminUser_isActive_idx" ON "BillingAdminUser"("isActive");

-- CreateIndex
CREATE INDEX "BillingConfig_shop_idx" ON "BillingConfig"("shop");

-- CreateIndex
CREATE INDEX "BillingConfig_key_idx" ON "BillingConfig"("key");

-- CreateIndex
CREATE UNIQUE INDEX "BillingConfig_key_shop_key" ON "BillingConfig"("key", "shop");
