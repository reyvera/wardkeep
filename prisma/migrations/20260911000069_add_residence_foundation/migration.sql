CREATE TYPE "ResidenceTenure" AS ENUM ('OWNED', 'RENTED', 'OTHER');
CREATE TYPE "ResidenceType" AS ENUM ('HOUSE', 'CONDO', 'TOWNHOME', 'MOBILE_HOME', 'OTHER');

CREATE TABLE "Residence" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "label" VARCHAR(120) NOT NULL,
  "type" "ResidenceType" NOT NULL,
  "tenure" "ResidenceTenure" NOT NULL,
  "isPrimaryResidence" BOOLEAN NOT NULL DEFAULT false,
  "householdOwnershipScope" "HouseholdRecordScope" NOT NULL DEFAULT 'UNKNOWN',
  "realEstateProfileId" TEXT,
  "insurancePolicyId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Residence_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ResidenceMember" (
  "id" TEXT NOT NULL,
  "residenceId" TEXT NOT NULL,
  "householdMemberId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ResidenceMember_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "HomeAsset" ADD COLUMN "residenceId" TEXT;
CREATE UNIQUE INDEX "Residence_realEstateProfileId_key" ON "Residence"("realEstateProfileId");
CREATE UNIQUE INDEX "Residence_insurancePolicyId_key" ON "Residence"("insurancePolicyId");
CREATE INDEX "Residence_userId_isActive_idx" ON "Residence"("userId", "isActive");
CREATE INDEX "Residence_userId_isPrimaryResidence_idx" ON "Residence"("userId", "isPrimaryResidence");
CREATE UNIQUE INDEX "ResidenceMember_residenceId_householdMemberId_key" ON "ResidenceMember"("residenceId", "householdMemberId");
CREATE INDEX "ResidenceMember_householdMemberId_idx" ON "ResidenceMember"("householdMemberId");
CREATE INDEX "HomeAsset_residenceId_idx" ON "HomeAsset"("residenceId");
ALTER TABLE "Residence" ADD CONSTRAINT "Residence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Residence" ADD CONSTRAINT "Residence_realEstateProfileId_fkey" FOREIGN KEY ("realEstateProfileId") REFERENCES "RealEstateProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Residence" ADD CONSTRAINT "Residence_insurancePolicyId_fkey" FOREIGN KEY ("insurancePolicyId") REFERENCES "InsurancePolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ResidenceMember" ADD CONSTRAINT "ResidenceMember_residenceId_fkey" FOREIGN KEY ("residenceId") REFERENCES "Residence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResidenceMember" ADD CONSTRAINT "ResidenceMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HomeAsset" ADD CONSTRAINT "HomeAsset_residenceId_fkey" FOREIGN KEY ("residenceId") REFERENCES "Residence"("id") ON DELETE SET NULL ON UPDATE CASCADE;
