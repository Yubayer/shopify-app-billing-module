-- AlterTable
ALTER TABLE "BillingSubscription" ADD COLUMN     "pendingCapAmount" INTEGER,
ADD COLUMN     "pendingCapUpdatedAt" TIMESTAMP(3);
