// Leituras da tela de Categorias feitas a partir das compras do mês (puras, sem banco).

import { PURCHASE_CATEGORIES, suggestKeyword, type PurchaseCategory } from "./categories.ts";

export type CategoryRow = { id: string; description: string; category: PurchaseCategory; amount: number };
export type CategorySlice = { key: PurchaseCategory; amount: number };

/** Nome para mostrar a partir da palavra-chave: "drogaria araujo" -> "Drogaria Araujo"; siglas curtas em maiúsculas. */
export function placeLabel(keyword: string): string {
  return keyword
    .split(" ")
    .map((w) => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

type Group = { keyword: string; count: number; total: number; byCat: Map<PurchaseCategory, number>; biggest: CategoryRow };

function groupByKeyword(rows: CategoryRow[]): Group[] {
  const groups = new Map<string, Group>();
  for (const r of rows) {
    if (r.amount <= 0) continue;
    const keyword = suggestKeyword(r.description);
    if (keyword.length < 2) continue;
    const g = groups.get(keyword) ?? { keyword, count: 0, total: 0, byCat: new Map(), biggest: r };
    g.count += 1;
    g.total += r.amount;
    g.byCat.set(r.category, (g.byCat.get(r.category) ?? 0) + r.amount);
    if (r.amount > g.biggest.amount) g.biggest = r;
    groups.set(keyword, g);
  }
  return [...groups.values()];
}

/** Onde mais se compra no mês: lugares com 2 compras ou mais, pelo número de compras e depois pelo valor. */
export function frequentPlaces(rows: CategoryRow[], limit = 4) {
  return groupByKeyword(rows)
    .filter((g) => g.count >= 2)
    .sort((a, b) => b.count - a.count || b.total - a.total)
    .slice(0, limit)
    .map((g) => ({
      keyword: g.keyword,
      label: placeLabel(g.keyword),
      count: g.count,
      total: g.total,
      average: Math.round(g.total / g.count),
      category: [...g.byCat.entries()].sort((a, b) => b[1] - a[1])[0][0],
    }));
}

/**
 * Palavras-chave que valeria criar: compras em Outros que se repetem com o mesmo começo de nome.
 * `purchaseId` é a maior delas, para abrir a gaveta de categoria já com a palavra-chave sugerida.
 */
export function keywordSuggestions(rows: CategoryRow[], existing: string[], limit = 3) {
  const taken = new Set(existing);
  return groupByKeyword(rows.filter((r) => r.category === "OUTROS"))
    .filter((g) => g.count >= 2 && !taken.has(g.keyword))
    .sort((a, b) => b.count - a.count || b.total - a.total)
    .slice(0, limit)
    .map((g) => ({ keyword: g.keyword, count: g.count, total: g.total, purchaseId: g.biggest.id }));
}

/** Categorias que mais mudaram de um mês para o outro (em valor), sem Outros. */
export function categoryChanges(cur: CategorySlice[], prev: CategorySlice[], limit = 5) {
  const a = new Map(cur.map((s) => [s.key, s.amount]));
  const b = new Map(prev.map((s) => [s.key, s.amount]));
  return PURCHASE_CATEGORIES.filter((k) => k !== "OUTROS" && (a.has(k) || b.has(k)))
    .map((key) => {
      const now = a.get(key) ?? 0;
      const before = b.get(key) ?? 0;
      return { key, now, before, diff: now - before, percent: before > 0 ? Math.round(((now - before) / before) * 100) : null };
    })
    .filter((c) => c.diff !== 0)
    .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))
    .slice(0, limit);
}
