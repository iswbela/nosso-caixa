import { prisma } from "@/lib/db";
import { ACTIVE_PURCHASE } from "@/lib/data";
import { HttpError, apiContext, body, handler, json } from "@/lib/api";
import { dayToDate, importSchema } from "@/lib/schemas";
import { assertCard } from "@/lib/guards";
import { matchProvisional } from "@/lib/open-finance";
import { brDay, isDayOnly } from "@/lib/purchase-time";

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
    // dividida com uma pessoa de fora: meio a meio ou tudo dela
    ...(r.contactId ? { splitMode: r.contactPercent >= 100 ? "SHARES" : "EQUAL", ownerWeight: r.contactPercent >= 100 ? 0 : 1 } : {}),
    contactId: r.contactId,
  }));
  const splitsOf = (contactId: string | null) =>
    contactId ? { splits: { create: [{ contactId, userId: null, weight: 1, amount: 0 }] } } : {};

  // Compras provisórias (Open Finance) deste cartão: a linha da fatura que bate com uma delas a substitui.
  const months = items.map((i) => i.firstMonth);
  const provisional = await prisma.cardPurchase.findMany({
    where: { groupId: ctx.groupId, cardId: data.cardId, provisional: true, firstMonth: { gte: Math.min(...months) - 1, lte: Math.max(...months) + 1 } },
    select: { id: true, description: true, amount: true, installments: true, firstMonth: true, purchasedAt: true },
  });
  const replaces = matchProvisional(
    items.map((i, n) => ({ amount: i.amount, installments: i.installments, firstMonth: i.firstMonth, date: data.rows[n].date })),
    provisional.map((p) => ({ ...p, date: brDay(p.purchasedAt) })),
  );

  if (data.commit) {
    const contactIds = [...new Set(items.map((i) => i.contactId).filter((id): id is string => Boolean(id)))];
    if (contactIds.length > 0) {
      const found = await prisma.contact.count({ where: { groupId: ctx.groupId, id: { in: contactIds } } });
      if (found !== contactIds.length) throw new HttpError(404, "Pessoa não encontrada");
    }
    const byId = new Map(provisional.map((p) => [p.id, p]));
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
      // A provisória vira a compra da fatura: valores da fatura, mas a divisão que a pessoa já tinha
      // escolhido nela é mantida quando a linha importada não define outra.
      for (const [n, id] of replaces.entries()) {
        const p = id ? byId.get(id) : undefined;
        if (!p) continue;
        const { contactId, shared, splitMode, ownerWeight, ...it } = items[n];
        const keepShare = !shared && !contactId;
        // a fatura só traz o dia: se o banco mandou o horário no mesmo dia, ele fica
        const keepTime = !isDayOnly(p.purchasedAt) && brDay(p.purchasedAt) === data.rows[n].date;
        await tx.cardPurchase.update({
          where: { id: p.id },
          data: {
            ...it,
            ...(keepTime ? { purchasedAt: p.purchasedAt } : {}),
            ...(keepShare
              ? {}
              : { shared, splitMode: splitMode ?? "EQUAL", ownerWeight: ownerWeight ?? 1, splits: { deleteMany: {}, ...splitsOf(contactId).splits } }),
            provisional: false,
            importId: created.id,
          },
        });
      }
      const fresh = items.filter((_, n) => !replaces[n]).map((i) => ({ ...i, groupId: ctx.groupId, cardId: data.cardId, createdById: ctx.user.id, importId: created.id }));
      // com pessoa: uma a uma, para gravar a divisão junto; sem pessoa: todas de uma vez
      for (const { contactId, ...i } of fresh.filter((f) => f.contactId)) await tx.cardPurchase.create({ data: { ...i, ...splitsOf(contactId) } });
      await tx.cardPurchase.createMany({ data: fresh.filter((f) => !f.contactId).map(({ contactId: _c, ...i }) => i) });
      return created;
    });
    const replaced = replaces.filter(Boolean).length;
    // provisórias desta fatura que não apareceram nela (ex.: compra cancelada): ficam para a pessoa revisar
    const leftover = provisional.filter((p) => p.firstMonth === data.invoiceMonth && !replaces.includes(p.id)).length;
    return json({ created: items.length - replaced, replaced, leftover, importId: imp.id }, 201);
  }

  const existing = await prisma.cardPurchase.findMany({
    where: {
      groupId: ctx.groupId,
      cardId: data.cardId,
      recurring: false,
      offInvoice: false, // lançamento de controle não é a compra em si: a linha da fatura entra normalmente
      provisional: false, // provisória não é duplicata: é substituída pela linha da fatura
      firstMonth: { gte: Math.min(...months) - 1, lte: Math.max(...months) + 1 },
      ...ACTIVE_PURCHASE,
    },
    select: { id: true, description: true, amount: true, installments: true, firstMonth: true, purchasedAt: true },
  });

  const taken = new Set<string>();
  const rows = items.map((it, n) => {
    const prov = replaces[n] ? provisional.find((p) => p.id === replaces[n]) : undefined;
    if (prov) return { duplicate: null, match: null, replaces: prov.description };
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
