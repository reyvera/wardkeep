CREATE TABLE "OperationalHeartbeat" (
  "component" VARCHAR(100) NOT NULL,
  "lastSeenAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "OperationalHeartbeat_pkey" PRIMARY KEY ("component")
);
