import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadGroup, pageMonth } from "@/lib/data";
import { categoryOf, ruleMatch, subcategoryOf } from "@/lib/categories";
import { installmentFor } from "@/lib/finance";
import { purchasesByCategory } from "@/lib/insights";
import { CategoriesView } from "./CategoriesView";

/** Dia da compra (AAAA-MM-DD) no fuso de Brasília. */
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m, first } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const [{ data }, rules] = await Promise.all([
    loadGroup(ctx.groupId, m),
    prisma.categoryRule.findMany({ where: { groupId: ctx.groupId }, orderBy: { keyword: "asc" } }),
  ]);
  const ruleList = rules.map((r) => ({ keyword: r.keyword, category: r.category, subcategoryId: r.subcategoryId }));

  // o mês em tela e os 5 anteriores, sem nenhum antes da primeira fatura importada
  const from = Math.max(m - 5, first ?? -Infinity);
  const months = Array.from({ length: m - from + 1 }, (_, k) => from + k).map((mm) => ({
    month: mm,
    mine: purchasesByCategory(data, ctx.user.id, mm, ruleList, "mine").items,
    invoice: purchasesByCategory(data, ctx.user.id, mm, ruleList, "invoice").items,
  }));

  // compras do mês em tela, com o valor de cada visão
  const mine = new Map(purchasesByCategory(data, ctx.user.id, m, ruleList, "mine").rows.map((r) => [r.id, r.amount]));
  const invoice = new Map(purchasesByCategory(data, ctx.user.id, m, ruleList, "invoice").rows.map((r) => [r.id, r.amount]));
  const purchases = data.purchases
    .filter((p) => mine.has(p.id) || invoice.has(p.id))
    .map((p) => {
      const inst = installmentFor(p, m)!;
      const auto = ruleMatch(p.description, ruleList, p.recurring);
      return {
        id: p.id,
        description: p.description,
        day: dayKey.format(p.purchasedAt ?? new Date()),
        installment: p.recurring ? "Assinatura" : inst.total > 1 ? `${inst.index}/${inst.total}` : "",
        category: categoryOf(p, ruleList),
        sub: subcategoryOf(p, ruleList),
        /** categoria escolhida só para esta compra */
        manual: p.category ?? null,
        /** a que as palavras-chave dariam */
        auto: auto.category,
        /** a subcategoria que a palavra-chave do grupo daria */
        autoSub: auto.subcategoryId,
        mine: mine.get(p.id) ?? 0,
        invoice: invoice.get(p.id) ?? 0,
      };
    })
    .sort((a, b) => b.day.localeCompare(a.day));

  // o que destas compras já cai no mês seguinte: parcelas que continuam e assinaturas ativas
  const started = new Map(data.purchases.filter((p) => p.firstMonth <= m).map((p) => [p.id, p]));
  const nextOf = (view: "mine" | "invoice") => {
    const out = { installments: 0, installmentCount: 0, subscriptions: 0 };
    for (const r of purchasesByCategory(data, ctx.user.id, m + 1, ruleList, view).rows) {
      const p = started.get(r.id);
      if (!p) continue;
      if (p.recurring) out.subscriptions += r.amount;
      else {
        out.installments += r.amount;
        out.installmentCount += 1;
      }
    }
    return out;
  };

  return (
    <CategoriesView
      month={m}
      months={months}
      purchases={purchases}
      rules={rules.map((r) => ({ id: r.id, keyword: r.keyword, category: r.category, subcategoryId: r.subcategoryId }))}
      next={{ mine: nextOf("mine"), invoice: nextOf("invoice") }}
    />
  );
}
