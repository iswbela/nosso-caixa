-- Categoria das compras do cartão
ALTER TABLE "CardPurchase" ADD COLUMN "category" TEXT;

CREATE TABLE "CategoryRule" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CategoryRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CategoryRule_groupId_keyword_key" ON "CategoryRule"("groupId", "keyword");

ALTER TABLE "CategoryRule" ADD CONSTRAINT "CategoryRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
