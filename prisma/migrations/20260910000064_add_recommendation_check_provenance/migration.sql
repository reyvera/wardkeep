-- Stable deterministic check identifiers supporting a recommendation.
ALTER TABLE "Recommendation" ADD COLUMN "supportingCheckIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
