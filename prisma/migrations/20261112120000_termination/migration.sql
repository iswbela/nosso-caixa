-- CreateEnum
CREATE TYPE "TerminationKind" AS ENUM ('SEM_JUSTA_CAUSA', 'ACORDO', 'PEDIDO', 'JUSTA_CAUSA');

-- AlterTable
ALTER TABLE "Income" ADD COLUMN     "excludeFromSplit" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "terminationId" TEXT;

-- CreateTable
CREATE TABLE "Termination" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "incomeId" TEXT,
    "kind" "TerminationKind" NOT NULL,
    "date" TEXT NOT NULL,
    "previousEndMonth" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Termination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Termination_groupId_idx" ON "Termination"("groupId");

-- CreateIndex
CREATE INDEX "Income_terminationId_idx" ON "Income"("terminationId");

-- AddForeignKey
ALTER TABLE "Income" ADD CONSTRAINT "Income_terminationId_fkey" FOREIGN KEY ("terminationId") REFERENCES "Termination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Termination" ADD CONSTRAINT "Termination_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Termination" ADD CONSTRAINT "Termination_incomeId_fkey" FOREIGN KEY ("incomeId") REFERENCES "Income"("id") ON DELETE SET NULL ON UPDATE CASCADE;

