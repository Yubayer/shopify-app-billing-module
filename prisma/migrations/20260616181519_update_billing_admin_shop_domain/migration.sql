/*
  Warnings:

  - You are about to drop the column `email` on the `BillingAdminUser` table. All the data in the column will be lost.
  - You are about to drop the column `name` on the `BillingAdminUser` table. All the data in the column will be lost.
  - You are about to drop the column `passwordHash` on the `BillingAdminUser` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[shopDomain]` on the table `BillingAdminUser` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "BillingAdminUser_email_idx";

-- DropIndex
DROP INDEX "BillingAdminUser_email_key";

-- AlterTable
ALTER TABLE "BillingAdminUser" DROP COLUMN "email",
DROP COLUMN "name",
DROP COLUMN "passwordHash",
ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shopDomain" TEXT NOT NULL DEFAULT 'admin.myshopify.com';

-- CreateIndex
CREATE UNIQUE INDEX "BillingAdminUser_shopDomain_key" ON "BillingAdminUser"("shopDomain");

-- CreateIndex
CREATE INDEX "BillingAdminUser_shopDomain_idx" ON "BillingAdminUser"("shopDomain");
