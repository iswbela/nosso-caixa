-- Divisão de uma compra entre várias pessoas (do grupo ou de fora).

-- AlterTable
ALTER TABLE "CardPurchase" ADD COLUMN "splitMode" TEXT NOT NULL DEFAULT 'EQUAL',
ADD COLUMN "ownerWeight" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "PurchaseSplit" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "contactId" TEXT,
    "userId" TEXT,
    "weight" INTEGER NOT NULL DEFAULT 1,
    "amount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PurchaseSplit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseSplit_purchaseId_idx" ON "PurchaseSplit"("purchaseId");

-- CreateIndex
CREATE INDEX "PurchaseSplit_contactId_idx" ON "PurchaseSplit"("contactId");

-- CreateIndex
CREATE INDEX "PurchaseSplit_userId_idx" ON "PurchaseSplit"("userId");

-- AddForeignKey
ALTER TABLE "PurchaseSplit" ADD CONSTRAINT "PurchaseSplit_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "CardPurchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseSplit" ADD CONSTRAINT "PurchaseSplit_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A divisão com uma pessoa de fora vira uma linha da nova tabela.
-- Meio a meio: partes iguais entre quem pagou e a pessoa. Tudo dela: cotas, com zero para quem pagou.
INSERT INTO "PurchaseSplit" ("id", "purchaseId", "contactId", "weight", "amount")
SELECT 'mig_' || "id", "id", "contactId", 1, 0
FROM "CardPurchase"
WHERE "contactId" IS NOT NULL AND "contactPercent" > 0;

UPDATE "CardPurchase"
SET "splitMode" = 'SHARES', "ownerWeight" = 0
WHERE "contactId" IS NOT NULL AND "contactPercent" >= 100;

-- As colunas antigas ("contactId" e "contactPercent") ficam no banco só por segurança:
-- o app deixa de lê-las e elas podem ser removidas numa próxima versão.
