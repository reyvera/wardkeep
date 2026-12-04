-- Household intelligence is additive. Existing user-scoped finance and readiness
-- history remains untouched; only a safe default household context is introduced.
CREATE TYPE "HouseholdMemberRole" AS ENUM ('ADULT', 'DEPENDENT');
CREATE TYPE "InsurancePolicyMemberRole" AS ENUM ('POLICY_HOLDER', 'INSURED_PERSON', 'BENEFICIARY');

ALTER TABLE "Household" ADD COLUMN "displayName" VARCHAR(120);
CREATE TABLE "HouseholdMember" (
  "id" TEXT NOT NULL,
  "householdId" TEXT NOT NULL,
  "linkedUserId" TEXT,
  "displayName" VARCHAR(120) NOT NULL,
  "role" "HouseholdMemberRole" NOT NULL,
  "contributesIncome" BOOLEAN NOT NULL DEFAULT false,
  "isFinanciallyResponsible" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "HouseholdMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "HouseholdMember_linkedUserId_key" ON "HouseholdMember"("linkedUserId");
CREATE INDEX "HouseholdMember_householdId_isActive_role_idx" ON "HouseholdMember"("householdId", "isActive", "role");
ALTER TABLE "HouseholdMember" ADD CONSTRAINT "HouseholdMember_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdMember" ADD CONSTRAINT "HouseholdMember_linkedUserId_fkey" FOREIGN KEY ("linkedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "IncomeSource" ADD COLUMN "householdMemberId" TEXT;
CREATE INDEX "IncomeSource_householdMemberId_idx" ON "IncomeSource"("householdMemberId");
ALTER TABLE "IncomeSource" ADD CONSTRAINT "IncomeSource_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "InsurancePolicyMember" (
  "id" TEXT NOT NULL,
  "insurancePolicyId" TEXT NOT NULL,
  "householdMemberId" TEXT NOT NULL,
  "role" "InsurancePolicyMemberRole" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InsurancePolicyMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InsurancePolicyMember_insurancePolicyId_householdMemberId_role_key" ON "InsurancePolicyMember"("insurancePolicyId", "householdMemberId", "role");
CREATE INDEX "InsurancePolicyMember_householdMemberId_role_idx" ON "InsurancePolicyMember"("householdMemberId", "role");
ALTER TABLE "InsurancePolicyMember" ADD CONSTRAINT "InsurancePolicyMember_insurancePolicyId_fkey" FOREIGN KEY ("insurancePolicyId") REFERENCES "InsurancePolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InsurancePolicyMember" ADD CONSTRAINT "InsurancePolicyMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing household owners receive a linked adult; users without a household
-- receive one first. No user-scoped record is reassigned or deleted.
INSERT INTO "Household" ("id", "ownerUserId", "createdAt", "updatedAt")
SELECT md5(random()::text || clock_timestamp()::text || u."id"), u."id", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User" u
LEFT JOIN "Household" h ON h."ownerUserId" = u."id"
WHERE h."id" IS NULL;

INSERT INTO "HouseholdMember" ("id", "householdId", "linkedUserId", "displayName", "role", "contributesIncome", "isFinanciallyResponsible", "createdAt", "updatedAt")
SELECT md5(random()::text || clock_timestamp()::text || u."id"), h."id", u."id", split_part(u."email", '@', 1), 'ADULT', false, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User" u
JOIN "Household" h ON h."ownerUserId" = u."id"
LEFT JOIN "HouseholdMember" hm ON hm."linkedUserId" = u."id"
WHERE hm."id" IS NULL;
