CREATE TYPE "PaymentSubmissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "StudentPaymentSubmission" (
  "id" TEXT NOT NULL,
  "messId" TEXT NOT NULL,
  "billId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "reference" TEXT NOT NULL,
  "note" TEXT,
  "status" "PaymentSubmissionStatus" NOT NULL DEFAULT 'PENDING',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudentPaymentSubmission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudentPaymentSubmission_messId_fkey" FOREIGN KEY ("messId") REFERENCES "Mess"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StudentPaymentSubmission_billId_fkey" FOREIGN KEY ("billId") REFERENCES "Bill"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StudentPaymentSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "StudentPaymentSubmission_messId_status_createdAt_idx" ON "StudentPaymentSubmission"("messId", "status", "createdAt");
CREATE INDEX "StudentPaymentSubmission_studentId_createdAt_idx" ON "StudentPaymentSubmission"("studentId", "createdAt");
CREATE INDEX "StudentPaymentSubmission_billId_status_idx" ON "StudentPaymentSubmission"("billId", "status");
