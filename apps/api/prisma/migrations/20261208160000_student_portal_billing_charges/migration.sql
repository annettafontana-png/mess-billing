CREATE TYPE "BillingChargeType" AS ENUM ('PERCENTAGE','FIXED');
ALTER TABLE "Bill" ADD COLUMN "additionalAmount" DECIMAL(10,2) NOT NULL DEFAULT 0;
CREATE TABLE "MessBillingCharge" ("id" TEXT NOT NULL,"messId" TEXT NOT NULL,"name" TEXT NOT NULL,"calculationType" "BillingChargeType" NOT NULL,"value" DECIMAL(10,2) NOT NULL,"isActive" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "MessBillingCharge_pkey" PRIMARY KEY ("id"));
ALTER TABLE "MessBillingCharge" ADD CONSTRAINT "MessBillingCharge_messId_fkey" FOREIGN KEY ("messId") REFERENCES "Mess"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "MessBillingCharge_messId_isActive_idx" ON "MessBillingCharge"("messId","isActive");