-- Additive deterministic check history. Existing score history remains untouched.
CREATE TABLE "ReadinessCheckSnapshot" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "readinessSnapshotId" TEXT NOT NULL,
  "checkId" VARCHAR(40) NOT NULL,
  "checkVersion" INTEGER NOT NULL,
  "pillar" "ReadinessPillarEnum" NOT NULL,
  "domain" VARCHAR(40) NOT NULL,
  "status" VARCHAR(30) NOT NULL,
  "applicability" VARCHAR(20) NOT NULL,
  "scoreEffect" INTEGER,
  "evidence" JSONB NOT NULL,
  "evidenceHash" VARCHAR(64) NOT NULL,
  "missingInputs" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "action" VARCHAR(240),
  "actionTarget" VARCHAR(240),
  "evaluatedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReadinessCheckSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReadinessCheckSnapshot_readinessSnapshotId_checkId_key" ON "ReadinessCheckSnapshot"("readinessSnapshotId", "checkId");
CREATE INDEX "ReadinessCheckSnapshot_userId_checkId_evaluatedAt_idx" ON "ReadinessCheckSnapshot"("userId", "checkId", "evaluatedAt");
ALTER TABLE "ReadinessCheckSnapshot" ADD CONSTRAINT "ReadinessCheckSnapshot_readinessSnapshotId_fkey" FOREIGN KEY ("readinessSnapshotId") REFERENCES "ReadinessSnapshot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
