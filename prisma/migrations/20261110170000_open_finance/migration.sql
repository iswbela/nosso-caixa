-- AlterTable
ALTER TABLE "Card" ADD COLUMN     "pluggyAccountId" TEXT,
ADD COLUMN     "pluggyConnectionId" TEXT,
ADD COLUMN     "syncFrom" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CardPurchase" ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "provisional" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "BankConnection" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "lastSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BankConnection_itemId_key" ON "BankConnection"("itemId");

-- CreateIndex
CREATE INDEX "BankConnection_groupId_idx" ON "BankConnection"("groupId");

-- CreateIndex
CREATE UNIQUE INDEX "CardPurchase_cardId_externalId_key" ON "CardPurchase"("cardId", "externalId");

-- AddForeignKey
ALTER TABLE "Card" ADD CONSTRAINT "Card_pluggyConnectionId_fkey" FOREIGN KEY ("pluggyConnectionId") REFERENCES "BankConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BankConnection" ADD CONSTRAINT "BankConnection_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
