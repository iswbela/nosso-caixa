-- AlterTable
ALTER TABLE "Plan" ADD COLUMN "details" JSONB;

-- CreateTable
CREATE TABLE "FxRate" (
    "code" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FxRate_pkey" PRIMARY KEY ("code")
);
