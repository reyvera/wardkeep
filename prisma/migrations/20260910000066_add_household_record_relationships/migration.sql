-- Additive descriptive attribution. Existing records remain UNKNOWN and no
-- account, debt, obligation, transaction, or readiness history is reassigned.
CREATE TYPE "HouseholdRecordScope" AS ENUM ('HOUSEHOLD', 'MEMBER', 'SHARED', 'UNKNOWN');
ALTER TABLE "Account" ADD COLUMN "ownershipScope" "HouseholdRecordScope" NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE "DebtProfile" ADD COLUMN "responsibilityScope" "HouseholdRecordScope" NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE "RecurringTransaction" ADD COLUMN "responsibilityScope" "HouseholdRecordScope" NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE "HouseholdObligation" ADD COLUMN "responsibilityScope" "HouseholdRecordScope" NOT NULL DEFAULT 'UNKNOWN';

CREATE TABLE "AccountMember" ("id" TEXT NOT NULL, "accountId" TEXT NOT NULL, "householdMemberId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AccountMember_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "AccountMember_accountId_householdMemberId_key" ON "AccountMember"("accountId", "householdMemberId");
CREATE INDEX "AccountMember_householdMemberId_idx" ON "AccountMember"("householdMemberId");
ALTER TABLE "AccountMember" ADD CONSTRAINT "AccountMember_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccountMember" ADD CONSTRAINT "AccountMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "DebtProfileMember" ("id" TEXT NOT NULL, "debtProfileId" TEXT NOT NULL, "householdMemberId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "DebtProfileMember_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "DebtProfileMember_debtProfileId_householdMemberId_key" ON "DebtProfileMember"("debtProfileId", "householdMemberId");
CREATE INDEX "DebtProfileMember_householdMemberId_idx" ON "DebtProfileMember"("householdMemberId");
ALTER TABLE "DebtProfileMember" ADD CONSTRAINT "DebtProfileMember_debtProfileId_fkey" FOREIGN KEY ("debtProfileId") REFERENCES "DebtProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DebtProfileMember" ADD CONSTRAINT "DebtProfileMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "RecurringTransactionMember" ("id" TEXT NOT NULL, "recurringTransactionId" TEXT NOT NULL, "householdMemberId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "RecurringTransactionMember_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "RecurringTransactionMember_recurringTransactionId_householdMemberId_key" ON "RecurringTransactionMember"("recurringTransactionId", "householdMemberId");
CREATE INDEX "RecurringTransactionMember_householdMemberId_idx" ON "RecurringTransactionMember"("householdMemberId");
ALTER TABLE "RecurringTransactionMember" ADD CONSTRAINT "RecurringTransactionMember_recurringTransactionId_fkey" FOREIGN KEY ("recurringTransactionId") REFERENCES "RecurringTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RecurringTransactionMember" ADD CONSTRAINT "RecurringTransactionMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "HouseholdObligationMember" ("id" TEXT NOT NULL, "householdObligationId" TEXT NOT NULL, "householdMemberId" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "HouseholdObligationMember_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "HouseholdObligationMember_householdObligationId_householdMemberId_key" ON "HouseholdObligationMember"("householdObligationId", "householdMemberId");
CREATE INDEX "HouseholdObligationMember_householdMemberId_idx" ON "HouseholdObligationMember"("householdMemberId");
ALTER TABLE "HouseholdObligationMember" ADD CONSTRAINT "HouseholdObligationMember_householdObligationId_fkey" FOREIGN KEY ("householdObligationId") REFERENCES "HouseholdObligation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdObligationMember" ADD CONSTRAINT "HouseholdObligationMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
