-- Additive compatibility migration: VehicleOwnership remains the acquisition/financing state.
ALTER TABLE "Vehicle"
  ADD COLUMN "registrationExpirationDate" DATE,
  ADD COLUMN "registrationStateOrRegion" VARCHAR(80),
  ADD COLUMN "mileageUpdatedAt" DATE,
  ADD COLUMN "householdOwnershipScope" "HouseholdRecordScope" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "debtProfileId" TEXT,
  ADD COLUMN "insurancePolicyId" TEXT;

CREATE TABLE "VehicleMember" (
  "id" TEXT NOT NULL,
  "vehicleId" TEXT NOT NULL,
  "householdMemberId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VehicleMember_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Vehicle_debtProfileId_key" ON "Vehicle"("debtProfileId");
CREATE INDEX "Vehicle_insurancePolicyId_idx" ON "Vehicle"("insurancePolicyId");
CREATE INDEX "Vehicle_userId_registrationExpirationDate_idx" ON "Vehicle"("userId", "registrationExpirationDate");
CREATE UNIQUE INDEX "VehicleMember_vehicleId_householdMemberId_key" ON "VehicleMember"("vehicleId", "householdMemberId");
CREATE INDEX "VehicleMember_householdMemberId_idx" ON "VehicleMember"("householdMemberId");
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_debtProfileId_fkey" FOREIGN KEY ("debtProfileId") REFERENCES "DebtProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_insurancePolicyId_fkey" FOREIGN KEY ("insurancePolicyId") REFERENCES "InsurancePolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VehicleMember" ADD CONSTRAINT "VehicleMember_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VehicleMember" ADD CONSTRAINT "VehicleMember_householdMemberId_fkey" FOREIGN KEY ("householdMemberId") REFERENCES "HouseholdMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
