-- CreateEnum
CREATE TYPE "PlanScope" AS ENUM ('ME', 'GROUP');

-- AlterTable
ALTER TABLE "ReserveMovement" ADD COLUMN "boxId" TEXT;

-- CreateTable
CREATE TABLE "ReserveBox" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" INTEGER NOT NULL DEFAULT 0,
    "targetMonth" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReserveBox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'VIAGEM',
    "name" TEXT NOT NULL,
    "scope" "PlanScope" NOT NULL DEFAULT 'GROUP',
    "startMonth" INTEGER NOT NULL,
    "targetMonth" INTEGER NOT NULL,
    "cost" INTEGER,
    "saved" INTEGER NOT NULL DEFAULT 0,
    "monthlySpend" INTEGER NOT NULL DEFAULT 0,
    "extras" JSONB NOT NULL DEFAULT '[]',
    "oneOffs" JSONB NOT NULL DEFAULT '[]',
    "countLikely" BOOLEAN NOT NULL DEFAULT true,
    "snapshot" JSONB,
    "boxId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReserveBox_groupId_idx" ON "ReserveBox"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_boxId_key" ON "Plan"("boxId");

-- CreateIndex
CREATE INDEX "Plan_groupId_idx" ON "Plan"("groupId");

-- CreateIndex
CREATE INDEX "ReserveMovement_boxId_idx" ON "ReserveMovement"("boxId");

-- AddForeignKey
ALTER TABLE "ReserveMovement" ADD CONSTRAINT "ReserveMovement_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "ReserveBox"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReserveBox" ADD CONSTRAINT "ReserveBox_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "ReserveBox"("id") ON DELETE SET NULL ON UPDATE CASCADE;
