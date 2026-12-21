ALTER TABLE "MediaAsset"
  ADD COLUMN "composeAspect" TEXT,
  ADD COLUMN "composeOffsetX" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "composeOffsetY" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "composeLut" TEXT,
  ADD COLUMN "composeAdjustments" JSONB,
  ADD COLUMN "composeText" JSONB,
  ADD COLUMN "composeMusic" TEXT;
