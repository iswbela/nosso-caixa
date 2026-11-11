-- CreateEnum
CREATE TYPE "ThirteenthMode" AS ENUM ('DECEMBER', 'SPLIT');

-- AlterTable
ALTER TABLE "Income" ADD COLUMN     "thirteenth" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "thirteenthMode" "ThirteenthMode" NOT NULL DEFAULT 'DECEMBER';
