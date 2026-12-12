-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'WARDEN';

-- AlterTable
ALTER TABLE "Mess" ADD COLUMN "hostelId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "hostelId" TEXT;

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN "fineAdjustment" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "fineAdjustmentNote" TEXT,
ADD COLUMN "fineAdjustedById" TEXT,
ADD COLUMN "fineAmount" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "StudentPaymentSubmission" ADD COLUMN "fineAtSubmission" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "receiptPath" TEXT,
ADD COLUMN "receiptMime" TEXT,
ADD COLUMN "receiptName" TEXT,
ADD COLUMN "receiptSize" INTEGER;

-- CreateTable
CREATE TABLE "Hostel" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hostel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HostelFinePolicy" (
    "id" TEXT NOT NULL,
    "hostelId" TEXT NOT NULL,
    "graceDay" INTEGER NOT NULL DEFAULT 15,
    "initialAmount" DECIMAL(10,2) NOT NULL DEFAULT 100,
    "escalationAfterDays" INTEGER NOT NULL DEFAULT 10,
    "escalationAmount" DECIMAL(10,2) NOT NULL DEFAULT 100,
    "maxAmount" DECIMAL(10,2),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HostelFinePolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsLog" (
    "id" TEXT NOT NULL,
    "messId" TEXT,
    "userId" TEXT,
    "billId" TEXT,
    "phone" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "providerResponse" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hostel_slug_key" ON "Hostel"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "HostelFinePolicy_hostelId_key" ON "HostelFinePolicy"("hostelId");

-- CreateIndex
CREATE INDEX "SmsLog_billId_idx" ON "SmsLog"("billId");

-- CreateIndex
CREATE INDEX "SmsLog_messId_createdAt_idx" ON "SmsLog"("messId", "createdAt");

-- CreateIndex
CREATE INDEX "Mess_hostelId_idx" ON "Mess"("hostelId");

-- CreateIndex
CREATE UNIQUE INDEX "User_hostelId_email_key" ON "User"("hostelId", "email");

-- CreateIndex
CREATE INDEX "User_hostelId_role_idx" ON "User"("hostelId", "role");

-- AddForeignKey
ALTER TABLE "Mess" ADD CONSTRAINT "Mess_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HostelFinePolicy" ADD CONSTRAINT "HostelFinePolicy_hostelId_fkey" FOREIGN KEY ("hostelId") REFERENCES "Hostel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
