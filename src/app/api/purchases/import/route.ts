import { prisma } from "@/lib/db";
import { ACTIVE_PURCHASE } from "@/lib/data";
import { HttpError, apiContext, body, handler, json } from "@/lib/api";
import { dayToDate, importSchema } from "@/lib/schemas";
import { assertCard } from "@/lib/guards";

// Importa os gastos de uma fatura (CSV/OFX já lidos no navegador) para UM cartão.
// Com `commit: false` só aponta o que já existe no cartão; com `commit: true` grava,
// registrando a importação para que ela possa ser desfeita e refeita depois.

const key = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z0-9]/g, "");

const DAY = 86400000;

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, importSchema);
  await assertCard(ctx.groupId, data.cardId);

  // Cada linha vira uma compra: parcelas são lançadas com o total e a fatura da 1ª parcela,
  // para que as próximas parcelas apareçam sozinhas nos meses seguintes.
  const items = data.rows.map((r) => ({
    description: r.description,
    amount: r.amount * r.installments,
    installments: r.installments,
    firstMonth: data.invoiceMonth - (r.installment - 1),
    purchasedAt: dayToDate(r.date),
    shared: r.contactId ? false : r.shared,
    contactId: r.contactId,
    contactPercent: r.contactId ? r.contactPercent : 0,
  }));

  if (data.commit) {
    const contactIds = [...new Set(items.map((i) => i.contactId).filter((id): id is string => Boolean(id)))];
    if (contactIds.length > 0) {
      const found = await prisma.contact.count({ where: { groupId: ctx.groupId, id: { in: contactIds } } });
      if (found !== contactIds.length) throw new HttpError(404, "Pessoa não encontrada");
    }
    const imp = await prisma.$transaction(async (tx) => {
      const created = await tx.statementImport.create({
        data: {
          groupId: ctx.groupId,
          cardId: data.cardId,
          createdById: ctx.user.id,
          fileName: data.fileName,
          format: data.format,
          invoiceMonth: data.invoiceMonth,
          count: items.length,
          total: data.rows.reduce((s, r) => s + r.amount, 0),
        },
      });
      await tx.cardPurchase.createMany({
        data: items.map((i) => ({ ...i, groupId: ctx.groupId, cardId: data.cardId, createdById: ctx.user.id, importId: created.id })),
      });
      return created;
    });
    return json({ created: items.length, importId: imp.id }, 201);
  }

  const months = items.map((i) => i.firstMonth);
  const existing = await prisma.cardPurchase.findMany({
    where: {
      groupId: ctx.groupId,
      cardId: data.cardId,
      recurring: false,
      offInvoice: false, // lançamento de controle não é a compra em si: a linha da fatura entra normalmente
      firstMonth: { gte: Math.min(...months) - 1, lte: Math.max(...months) + 1 },
      ...ACTIVE_PURCHASE,
    },
    select: { id: true, description: true, amount: true, installments: true, firstMonth: true, purchasedAt: true },
  });

  const taken = new Set<string>();
  const rows = items.map((it) => {
    const same = existing.filter((e) => e.amount === it.amount && e.installments === it.installments);
    // já importado: mesmo nome, valor, parcelas e fatura (cada compra existente só "cobre" uma linha)
    const exact = same.find((e) => !taken.has(e.id) && e.firstMonth === it.firstMonth && key(e.description) === key(it.description));
    if (exact) {
      taken.add(exact.id);
      return { duplicate: "exact" as const, match: exact.description };
    }
    // parecido: mesmo valor em data próxima (ex.: lançado antes pelo chat com outro nome)
    const similar = same.find((e) =>
      it.installments > 1 ? e.firstMonth === it.firstMonth : Math.abs(e.purchasedAt.getTime() - it.purchasedAt.getTime()) <= 2 * DAY,
    );
    return similar ? { duplicate: "similar" as const, match: similar.description } : { duplicate: null, match: null };
  });

  return json({ rows });
});
