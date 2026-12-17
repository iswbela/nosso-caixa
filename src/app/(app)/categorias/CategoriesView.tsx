"use client";

import { Fragment, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useApp, type SubcategoryOpt } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount, Modal, SearchBox, Switch } from "@/components/ui";
import {
  BUILTIN_RULES,
  PURCHASE_CATEGORIES,
  PURCHASE_CATEGORY_COLOR as COLOR,
  PURCHASE_CATEGORY_ICON as ICON,
  PURCHASE_CATEGORY_LABEL as LABEL,
  isPurchaseCategory,
  normalize,
  suggestKeyword,
  type PurchaseCategory,
} from "@/lib/categories";
import { categoryChanges, frequentPlaces, keywordSuggestions } from "@/lib/category-insights";
import { brl, pct } from "@/lib/money";
import { monthLabel, monthShortLabel } from "@/lib/month";
import { matchesQuery } from "@/lib/search";
import { api } from "@/lib/client";

type View = "mine" | "invoice";
type Slice = { key: PurchaseCategory; amount: number; subs?: { id: string; amount: number }[] };
type MonthRow = { month: number; mine: Slice[]; invoice: Slice[] };
type Purchase = {
  id: string;
  description: string;
  day: string;
  installment: string;
  category: PurchaseCategory;
  /** subcategoria final (escolhida ou da palavra-chave) */
  sub: string | null;
  manual: string | null;
  auto: PurchaseCategory;
  autoSub: string | null;
  mine: number;
  invoice: number;
};
type Rule = { id: string; keyword: string; category: string; subcategoryId: string | null };
type Next = { installments: number; installmentCount: number; subscriptions: number };

const label = (k: string) => (isPurchaseCategory(k) ? LABEL[k] : k);
const icon = (k: string) => (isPurchaseCategory(k) ? ICON[k] : "dots");

const color = (k: PurchaseCategory) => COLOR[k];
/** Outros aparece listrado: é o que ainda falta categorizar. */
const swatch = (k: PurchaseCategory) => (k === "OUTROS" ? "var(--ct-hatch)" : color(k));

const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
/** "R$ 5.425" */
const brl0 = (cents: number) => `R$ ${Math.round(cents / 100).toLocaleString("pt-BR")}`;
/** "janeiro" */
const monthName = (m: number) => monthLabel(m).split(" ")[0].toLowerCase();
const share = (v: number, total: number) => {
  const p = (v / Math.max(1, total)) * 100;
  return p > 0 && p < 1 ? "<1%" : pct(Math.round(p));
};
const signed = (cents: number) => `${cents > 0 ? "+" : "−"}${brl(Math.abs(cents))}`;
/** "12/12" */
function shortDay(day: string) {
  const [, mo, d] = day.split("-");
  return `${d}/${mo}`;
}

const EXAMPLES = ["araujo", "paypal", "enjoei", "uber", "netflix"];

export function CategoriesView({
  month,
  months,
  purchases,
  rules,
  next,
}: {
  month: number;
  months: MonthRow[];
  purchases: Purchase[];
  rules: Rule[];
  next: Record<View, Next>;
}) {
  const { setMonth, mutate, subcategories } = useApp();
  const subName = (id: string | null) => (id ? subcategories.find((x) => x.id === id)?.name : undefined);
  /** "Carro e gasolina › Estacionamento" */
  const fullLabel = (c: string, sub: string | null) => [label(c), subName(sub)].filter(Boolean).join(" › ");
  const [view, setView] = useState<View>("mine");
  const [sel, setSel] = useState<PurchaseCategory | null>(null);
  const [selSub, setSelSub] = useState<string | null>(null);
  const [hover, setHover] = useState<PurchaseCategory | null>(null);
  const [hoverMonth, setHoverMonth] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"date" | "value">("date");
  const [limit, setLimit] = useState(20);
  const [editing, setEditing] = useState<Purchase | null>(null);

  // ---------------------------------------------------------------- números do mês
  const idx = months.findIndex((r) => r.month === month);
  const cur = months[idx];
  const prevRow = idx > 0 && months[idx - 1].month === month - 1 ? months[idx - 1] : null;
  const slices = cur?.[view] ?? [];
  const total = sum(slices);
  const prevTotal = prevRow ? sum(prevRow[view]) : null;
  const delta = prevTotal ? (total - prevTotal) / prevTotal : null;
  const totals = months.map((r) => sum(r[view]));
  const avg = totals.length ? totals.reduce((s, t) => s + t, 0) / totals.length : 0;

  const value = (p: Purchase) => p[view];
  const live = purchases.filter((p) => value(p) > 0);
  const parceladas = live.filter((p) => /^\d+\/\d+$/.test(p.installment)).length;
  const nx = next[view];
  const outros = slices.find((s) => s.key === "OUTROS")?.amount ?? 0;
  const outrosCount = live.filter((p) => p.category === "OUTROS").length;

  const rows = live.map((p) => ({ id: p.id, description: p.description, category: p.category, amount: value(p) }));
  const places = frequentPlaces(rows);
  const suggestions = keywordSuggestions(
    rows,
    rules.map((r) => r.keyword),
  );
  const changes = prevRow ? categoryChanges(slices, prevRow[view]) : [];

  // ranking das categorias com Outros sempre no fim; a pizza segue a mesma ordem
  const ordered = [...slices.filter((s) => s.key !== "OUTROS"), ...slices.filter((s) => s.key === "OUTROS")];
  const prevBy = new Map((prevRow?.[view] ?? []).map((s) => [s.key, s.amount]));
  const max = Math.max(1, ...slices.map((s) => s.amount));
  const active = hover ?? sel;
  const activeSlice = active ? slices.find((s) => s.key === active) : undefined;
  const pick = (k: PurchaseCategory) => {
    setSel(sel === k ? null : k);
    setSelSub(null);
  };
  const pickSub = (k: PurchaseCategory, id: string) => {
    setSel(k);
    setSelSub(selSub === id ? null : id);
  };

  // ---------------------------------------------------------------- histórico
  const order = new Map(ordered.map((s, i) => [s.key, i]));
  const hist = months.map((r) => {
    const parts = r[view]
      .filter((s) => !sel || s.key === sel)
      .sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99) || b.amount - a.amount);
    return { month: r.month, parts, amount: sum(parts) };
  });
  const histMax = Math.max(1, ...hist.map((h) => h.amount)) * 1.08;
  const histAvg = hist.length ? hist.reduce((s, h) => s + h.amount, 0) / hist.length : 0;
  const hovered = hist.find((h) => h.month === hoverMonth);

  // ---------------------------------------------------------------- compras
  const list = live
    .filter((p) => (!sel || p.category === sel) && (!selSub || p.sub === selSub) && matchesQuery(p.description, query))
    .sort((a, b) => (sort === "date" ? b.day.localeCompare(a.day) : value(b) - value(a)));
  const listTotal = list.reduce((s, p) => s + value(p), 0);
  const inList = ordered.filter((s) => live.some((p) => p.category === s.key)).map((s) => s.key);
  const subsInList = sel ? [...new Set(live.filter((p) => p.category === sel && p.sub).map((p) => p.sub!))].filter((id) => subName(id)) : [];
  const toList = () => document.getElementById("ct-compras")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="ct">
      <section className="ct-head">
        <div>
          <h1>Categorias</h1>
          <p>Para onde foi o dinheiro do cartão em {monthLabel(month).toLowerCase()}. As compras entram sozinhas pelas palavras-chave.</p>
        </div>
        <div className="ct-head-actions">
          <div className="ct-month">
            <button type="button" aria-label="Mês anterior" disabled={idx <= 0} onClick={() => setMonth(month - 1)}>
              <Icon name="left" />
            </button>
            <span>{monthLabel(month)}</span>
            <button type="button" aria-label="Próximo mês" onClick={() => setMonth(month + 1)}>
              <Icon name="right" />
            </button>
          </div>
          <div className="ct-seg" role="group" aria-label="O que somar">
            <button type="button" className={view === "mine" ? "on" : ""} aria-pressed={view === "mine"} onClick={() => setView("mine")}>
              Minha parte
            </button>
            <button type="button" className={view === "invoice" ? "on" : ""} aria-pressed={view === "invoice"} onClick={() => setView("invoice")}>
              Fatura inteira
            </button>
          </div>
        </div>
      </section>

      <section className="ct-kpis">
        <div className="ct-kpi">
          <span className="ct-kpi-l">{view === "mine" ? "Sua parte no mês" : "Faturas dos seus cartões"}</span>
          <Amount cents={total} size="md" />
          <span className="ct-kpi-s">
            {delta != null && prevTotal != null ? (
              <>
                <span className={`ct-delta ${delta > 0 ? "up" : "down"}`}>
                  {delta > 0 ? "↑" : "↓"} {pct(Math.abs(Math.round(delta * 100)))}
                </span>
                vs {monthName(month - 1)} ({brl0(prevTotal)})
              </>
            ) : (
              "primeiro mês importado"
            )}
          </span>
        </div>
        <div className="ct-kpi">
          <span className="ct-kpi-l">{totals.length > 1 ? `Média dos últimos ${totals.length} meses` : "Média dos meses"}</span>
          <span className="ct-kpi-v money">{totals.length > 1 ? brl0(avg) : "–"}</span>
          <span className="ct-kpi-s">
            {totals.length > 1
              ? `${monthName(month)[0].toUpperCase()}${monthName(month).slice(1)} ficou ${brl0(Math.abs(avg - total))} ${total <= avg ? "abaixo" : "acima"} da média`
              : "Aparece quando houver mais de um mês importado"}
          </span>
        </div>
        <div className="ct-kpi">
          <span className="ct-kpi-l">Compras no mês</span>
          <span className="ct-kpi-v money">{live.length}</span>
          <span className="ct-kpi-s">
            {live.length > 0 ? `ticket médio de ${brl(Math.round(total / live.length))}` : "nenhuma compra"}
            {parceladas > 0 && ` · ${parceladas} ${parceladas === 1 ? "parcelada" : "parceladas"}`}
          </span>
        </div>
        <div className="ct-kpi">
          <span className="ct-kpi-l">Já comprometido em {monthName(month + 1)}</span>
          <span className="ct-kpi-v money">{brl(nx.installments + nx.subscriptions)}</span>
          <span className="ct-kpi-s">
            parcelas {brl(nx.installments)} · assinaturas {brl(nx.subscriptions)}
          </span>
        </div>
      </section>

      <div className="ct-main">
        <section className="panel ct-card ct-dist">
          <div className="ct-card-head">
            <h2>Distribuição por categoria</h2>
            <span className="ct-hint">Toque numa categoria para ver as compras dela</span>
          </div>
          {slices.length === 0 ? (
            <div className="empty">Nenhuma compra neste mês.</div>
          ) : (
            <div className="ct-dist-body">
              <div className="ct-donut-wrap">
                <Donut
                  slices={ordered}
                  total={total}
                  active={active}
                  onHover={setHover}
                  onPick={pick}
                  center={
                    activeSlice ? (
                      <>
                        <span className="ct-donut-l">{LABEL[activeSlice.key]}</span>
                        <span className="ct-donut-v money">{brl(activeSlice.amount)}</span>
                        <span className="ct-donut-s">{share(activeSlice.amount, total)} do mês</span>
                      </>
                    ) : (
                      <>
                        <span className="ct-donut-l">{view === "mine" ? "Sua parte" : "Fatura inteira"}</span>
                        <span className="ct-donut-v money">{brl0(total)}</span>
                        {delta != null && (
                          <span className="ct-donut-s">
                            {delta > 0 ? "↑" : "↓"} {pct(Math.abs(Math.round(delta * 100)))} vs {monthShortLabel(month - 1).split(" ")[0].toLowerCase()}
                          </span>
                        )}
                      </>
                    )
                  }
                />
                {outros > 0 && (
                  <span className="ct-legend">
                    <i style={{ background: swatch("OUTROS") }} /> Sem categoria (Outros)
                  </span>
                )}
              </div>
              <table className="ct-table">
                <thead>
                  <tr>
                    <th scope="col">Categoria</th>
                    <th scope="col">Do mês</th>
                    {prevRow && <th scope="col">vs {monthShortLabel(month - 1).split(" ")[0].toLowerCase()}</th>}
                    <th scope="col">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {ordered.map((s) => {
                    const on = sel === s.key;
                    const before = prevBy.get(s.key);
                    const d = before ? Math.round(((s.amount - before) / before) * 100) : null;
                    const subs = (s.subs ?? []).filter((x) => subName(x.id));
                    const rest = s.amount - subs.reduce((t, x) => t + x.amount, 0);
                    return (
                      <Fragment key={s.key}>
                      <tr
                        className={`${on ? "on" : ""}${hover === s.key ? " hover" : ""}${s.key === "OUTROS" ? " pinned" : ""}`}
                        onMouseEnter={() => setHover(s.key)}
                        onMouseLeave={() => setHover(null)}
                      >
                        <th scope="row">
                          <button type="button" aria-pressed={on} onClick={() => pick(s.key)}>
                            <span className="ct-name">
                              <i style={{ background: swatch(s.key) }} />
                              {LABEL[s.key]}
                            </span>
                            <span className="ct-track">
                              <span style={{ width: `${(s.amount / max) * 100}%`, background: color(s.key) }} />
                            </span>
                          </button>
                        </th>
                        <td className="money ct-muted">{share(s.amount, total)}</td>
                        {prevRow && (
                          <td className={`money ${d == null ? "ct-muted" : d > 0 ? "ct-up" : d < 0 ? "ct-down" : "ct-muted"}`}>
                            {d == null ? "novo" : d === 0 ? "= 0%" : `${d > 0 ? "↑" : "↓"} ${pct(Math.abs(d))}`}
                          </td>
                        )}
                        <td className="money ct-strong">{brl(s.amount)}</td>
                      </tr>
                      {subs.map((x) => (
                        <tr key={x.id} className={`ct-subrow${selSub === x.id ? " on" : ""}`}>
                          <th scope="row">
                            <button type="button" aria-pressed={selSub === x.id} onClick={() => pickSub(s.key, x.id)}>
                              <span className="ct-name">{subName(x.id)}</span>
                            </button>
                          </th>
                          <td className="money ct-muted">{share(x.amount, total)}</td>
                          {prevRow && <td />}
                          <td className="money">{brl(x.amount)}</td>
                        </tr>
                      ))}
                      {subs.length > 0 && rest > 0 && (
                        <tr className="ct-subrow rest">
                          <th scope="row">
                            <span className="ct-name">Sem subcategoria</span>
                          </th>
                          <td className="money ct-muted">{share(rest, total)}</td>
                          {prevRow && <td />}
                          <td className="money ct-muted">{brl(rest)}</td>
                        </tr>
                      )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="ct-side">
          {outros > 0 && (
            <section className="ct-callout">
              <div className="ct-callout-h">
                <span className="ct-callout-ico">
                  <Icon name="dots" />
                </span>
                <h2>{share(outros, total)} do mês ainda está em Outros</h2>
              </div>
              <p>
                {outrosCount} {outrosCount === 1 ? "compra soma" : "compras somam"} {brl(outros)} sem categoria. Dê categoria a uma e marque “as parecidas também”: a palavra-chave leva as próximas
                junto.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSel("OUTROS");
                  toList();
                }}
              >
                {outrosCount === 1 ? "Categorizar a compra" : `Categorizar as ${outrosCount} compras`}
              </button>
            </section>
          )}

          {changes.length > 0 && (
            <section className="panel ct-card">
              <h2>O que mais mudou desde {monthName(month - 1)}</h2>
              <ul className="ct-rows">
                {changes.map((c) => (
                  <li key={c.key}>
                    <i style={{ background: swatch(c.key) }} />
                    <span className="ct-grow">{LABEL[c.key]}</span>
                    <b className={`money ${c.diff > 0 ? "ct-up" : "ct-down"}`}>{signed(c.diff)}</b>
                    <small className="money">{c.percent == null ? "novo" : `${c.percent > 0 ? "+" : "−"}${pct(Math.abs(c.percent))}`}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {places.length > 0 && (
            <section className="panel ct-card">
              <div className="ct-card-head">
                <h2>Onde você mais compra</h2>
                <span className="ct-hint">no mês</span>
              </div>
              <ul className="ct-places">
                {places.map((p) => (
                  <li key={p.keyword}>
                    <span className="ct-count money">{p.count}×</span>
                    <span className="ct-grow">
                      <b>{p.label}</b>
                      <small className="money">
                        {LABEL[p.category]} · média {brl(p.average)}
                      </small>
                    </span>
                    <b className="money">{brl(p.total)}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {hist.length > 0 && (
        <section className="panel ct-card">
          <div className="ct-card-head">
            <h2>{sel ? `${LABEL[sel]} nos últimos meses` : hist.length > 1 ? `Últimos ${hist.length} meses por categoria` : "Mês por categoria"}</h2>
            <span className="ct-hint money">
              {hovered
                ? `${monthLabel(hovered.month)} · ${brl(hovered.amount)}${hist.length > 1 ? ` · ${brl0(Math.abs(hovered.amount - histAvg))} ${hovered.amount >= histAvg ? "acima" : "abaixo"} da média` : ""}`
                : "Toque num mês para abrir"}
            </span>
          </div>
          <div className="ct-hist" style={{ gridTemplateColumns: `repeat(${hist.length}, minmax(0, 1fr))` }}>
            {hist.length > 1 && (
              <div className="ct-avg" style={{ bottom: `${(histAvg / histMax) * 100}%` }}>
                <span className="money">média {brl0(histAvg)}</span>
              </div>
            )}
            {hist.map((h) => (
              <button
                key={h.month}
                type="button"
                className={`ct-col${h.month === month ? " on" : ""}${hoverMonth != null && hoverMonth !== h.month ? " dim" : ""}`}
                onClick={() => setMonth(h.month)}
                onMouseEnter={() => setHoverMonth(h.month)}
                onMouseLeave={() => setHoverMonth(null)}
                onFocus={() => setHoverMonth(h.month)}
                onBlur={() => setHoverMonth(null)}
                aria-current={h.month === month ? "true" : undefined}
                aria-label={`${monthLabel(h.month)}: ${brl(h.amount)}`}
              >
                <span className="ct-col-v money">{h.amount > 0 ? brl0(h.amount) : "–"}</span>
                <span className="ct-col-bar" style={{ height: `${(h.amount / histMax) * 100}%` }}>
                  {h.parts.map((s) => (
                    <span key={s.key} style={{ flexGrow: s.amount, background: swatch(s.key) }} />
                  ))}
                </span>
              </button>
            ))}
          </div>
          <div className="ct-hist-m" style={{ gridTemplateColumns: `repeat(${hist.length}, minmax(0, 1fr))` }}>
            {hist.map((h) => (
              <span key={h.month} className={h.month === month ? "on" : ""}>
                {monthShortLabel(h.month)}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="panel ct-card" id="ct-compras">
        <div className="ct-card-head ct-list-head">
          <div>
            <h2>{sel ? `Compras em ${fullLabel(sel, selSub)}` : "Compras do mês"}</h2>
            <span className="ct-hint money">
              {list.length} {list.length === 1 ? "compra" : "compras"} · {brl(listTotal)}
            </span>
          </div>
          <div className="ct-list-tools">
            <SearchBox value={query} onChange={setQuery} placeholder="Buscar compra" />
            <div className="ct-seg sm" role="group" aria-label="Ordenar">
              <button type="button" className={sort === "date" ? "on" : ""} aria-pressed={sort === "date"} onClick={() => setSort("date")}>
                Recentes
              </button>
              <button type="button" className={sort === "value" ? "on" : ""} aria-pressed={sort === "value"} onClick={() => setSort("value")}>
                Maiores
              </button>
            </div>
          </div>
        </div>
        <div className="ct-chips" role="group" aria-label="Filtrar por categoria">
          <button type="button" className={!sel ? "on" : ""} aria-pressed={!sel} onClick={() => setSel(null)}>
            Todas
          </button>
          {inList.map((k) => (
            <button key={k} type="button" className={sel === k ? "on" : ""} aria-pressed={sel === k} onClick={() => pick(k)}>
              <i style={{ background: swatch(k) }} />
              {LABEL[k]}
            </button>
          ))}
        </div>
        {sel && subsInList.length > 0 && (
          <div className="ct-chips ct-subchips" role="group" aria-label={`Filtrar ${LABEL[sel]} por subcategoria`}>
            <button type="button" className={!selSub ? "on" : ""} aria-pressed={!selSub} onClick={() => setSelSub(null)}>
              Todas de {LABEL[sel]}
            </button>
            {subsInList.map((id) => (
              <button key={id} type="button" className={selSub === id ? "on" : ""} aria-pressed={selSub === id} onClick={() => pickSub(sel, id)}>
                {subName(id)}
              </button>
            ))}
          </div>
        )}
        {list.length === 0 ? (
          <div className="empty">Nenhuma compra encontrada.</div>
        ) : (
          <ul className="ct-items">
            {list.slice(0, limit).map((p) => {
              const sub = [p.installment, view === "mine" && p.invoice > p.mine ? `sua parte de ${brl(p.invoice)}` : ""].filter(Boolean).join(" · ");
              return (
                <li key={p.id}>
                  <span className="ct-item-d money">{shortDay(p.day)}</span>
                  <span className="ct-item-desc">
                    <b>{p.description}</b>
                    <small>
                      <span className="ct-item-dm">{shortDay(p.day)} · </span>
                      {sub || "à vista"}
                    </small>
                  </span>
                  <button
                    type="button"
                    className={`ct-chip${p.manual ? " manual" : ""}`}
                    onClick={() => setEditing(p)}
                    aria-label={`Categoria de ${p.description}: ${fullLabel(p.category, p.sub)}. Alterar`}
                    title={fullLabel(p.category, p.sub)}
                  >
                    <i style={{ background: swatch(p.category) }} />
                    {/* com subcategoria, o chip mostra só ela: a cor já diz a categoria */}
                    {subName(p.sub) ?? LABEL[p.category]}
                    <Icon name="down" />
                  </button>
                  <span className="money ct-item-v">{brl(value(p))}</span>
                </li>
              );
            })}
          </ul>
        )}
        {list.length > limit && (
          <button type="button" className="btn ct-more" onClick={() => setLimit(limit + 30)}>
            Mostrar mais {Math.min(30, list.length - limit)} de {list.length - limit}
          </button>
        )}
      </section>

      <section className="panel ct-card">
        <div>
          <h2>Palavras-chave</h2>
          <p className="ct-hint">É assim que as compras ganham categoria sozinhas. As suas vencem as que já vêm com o app.</p>
        </div>
        <div className="ct-kw">
          <div className={`ct-kw-box${rules.length === 0 ? " is-empty" : ""}`}>
            <span className="ct-eyebrow">Suas palavras-chave</span>
            {rules.length === 0 ? (
              <>
                <b>Nenhuma ainda</b>
                <p>Ao mudar a categoria de uma compra e marcar “as parecidas também”, a palavra-chave aparece aqui, e dá para apagar quando quiser.</p>
              </>
            ) : (
              <ul className="ct-rules">
                {rules.map((r) => (
                  <li key={r.id}>
                    <code>{r.keyword}</code>
                    <Icon name="right" />
                    <span className="ct-grow ct-rule-c">
                      <Icon name={icon(r.category)} /> {fullLabel(r.category, r.subcategoryId)}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Apagar a palavra-chave ${r.keyword}`}
                      onClick={() => mutate("DELETE", `/api/category-rules/${r.id}`, undefined, "Palavra-chave apagada")}
                    >
                      <Icon name="trash" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ct-kw-box soft">
            <span className="ct-eyebrow">Sugestões tiradas de Outros</span>
            {suggestions.length === 0 ? (
              <p>Nada para sugerir agora: nenhuma compra em Outros se repete neste mês.</p>
            ) : (
              <ul className="ct-sugs">
                {suggestions.map((s) => (
                  <li key={s.keyword}>
                    <code>{s.keyword}</code>
                    <small className="ct-grow money">
                      {s.count} compras · {brl(s.total)}
                    </small>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => {
                        const p = purchases.find((x) => x.id === s.purchaseId);
                        if (p) setEditing(p);
                      }}
                    >
                      Dar categoria
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ct-kw-box soft">
            <span className="ct-eyebrow">Já vêm com o app</span>
            <div className="ct-pills">
              {EXAMPLES.map((k) => {
                const c = BUILTIN_RULES.find(([kk]) => kk === k)?.[1];
                return c ? (
                  <span key={k}>
                    {k[0].toUpperCase() + k.slice(1)} → {LABEL[c]}
                  </span>
                ) : null;
              })}
            </div>
            <details className="ct-builtin">
              <summary>Ver todas</summary>
              <dl>
                {PURCHASE_CATEGORIES.map((c) => {
                  const ks = BUILTIN_RULES.filter(([, cc]) => cc === c).map(([k]) => k.trim());
                  return ks.length ? (
                    <div key={c}>
                      <dt>{LABEL[c]}</dt>
                      <dd>{ks.join(", ")}</dd>
                    </div>
                  ) : null;
                })}
              </dl>
            </details>
          </div>
        </div>
      </section>

      <SubcategoriesCard />

      {editing && <CategorySheet purchase={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/** Pizza (rosca) do mês, na ordem da tabela, com 2px de respiro entre as fatias. */
function Donut({
  slices,
  total,
  active,
  onHover,
  onPick,
  center,
}: {
  slices: Slice[];
  total: number;
  active: PurchaseCategory | null;
  onHover: (k: PurchaseCategory | null) => void;
  onPick: (k: PurchaseCategory) => void;
  center: ReactNode;
}) {
  const size = 220;
  const r = 86;
  const c = 2 * Math.PI * r;
  const gap = slices.length > 1 ? 2 : 0;
  let start = 0;
  return (
    <div className="ct-donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Gráfico de pizza do gasto por categoria">
        <defs>
          <pattern id="ct-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" style={{ fill: "var(--panel-3)" }} />
            <rect width="3" height="6" style={{ fill: color("OUTROS") }} />
          </pattern>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="28" style={{ stroke: "var(--panel-2)" }} />
        {slices.map((s) => {
          const len = (s.amount / Math.max(1, total)) * c;
          const el = (
            <circle
              key={s.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={active === s.key ? 32 : 28}
              strokeDasharray={`${Math.max(len - gap, 0.5)} ${c}`}
              strokeDashoffset={-start}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ stroke: s.key === "OUTROS" ? "url(#ct-hatch)" : color(s.key), opacity: active && active !== s.key ? 0.3 : 1 }}
              onMouseEnter={() => onHover(s.key)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onPick(s.key)}
            >
              <title>{`${LABEL[s.key]}: ${brl(s.amount)}`}</title>
            </circle>
          );
          start += len;
          return el;
        })}
      </svg>
      <div className="ct-donut-c">{center}</div>
    </div>
  );
}

/** Gaveta "Categoria da compra": escolhe a categoria (e a subcategoria) e, se quiser, cria a palavra-chave para as parecidas. */
function CategorySheet({ purchase, onClose }: { purchase: Purchase; onClose: () => void }) {
  const { mutate, subcategories } = useApp();
  const [cat, setCat] = useState<PurchaseCategory>(purchase.category);
  const [sub, setSub] = useState<string | null>(purchase.sub);
  const [subLabel, setSubLabel] = useState(() => subcategories.find((x) => x.id === purchase.sub)?.name ?? "");
  const [similar, setSimilar] = useState(true);
  const [keyword, setKeyword] = useState(() => suggestKeyword(purchase.description));
  const [busy, setBusy] = useState(false);
  const k = normalize(keyword);
  const matches = similar && k.length >= 2 && ` ${normalize(purchase.description)} `.includes(` ${k}`);

  function pickCat(c: PurchaseCategory) {
    setCat(c);
    // a subcategoria é de uma categoria só
    if (c !== cat) setSub(null);
  }

  async function save() {
    setBusy(true);
    let ok: boolean;
    const name = sub && subLabel ? ` › ${subLabel}` : "";
    if (similar) {
      ok = await mutate("POST", "/api/category-rules", { keyword, category: cat, subcategoryId: sub }, `Compras com “${k}” agora são ${LABEL[cat]}${name}`);
      // a escolha só desta compra sairia na frente da palavra-chave: volta para o automático
      if (ok && purchase.manual) ok = await mutate("PATCH", `/api/purchases/${purchase.id}`, { category: null, subcategoryId: null });
    } else {
      const auto = cat === purchase.auto && sub === purchase.autoSub;
      ok = await mutate("PATCH", `/api/purchases/${purchase.id}`, auto ? { category: null, subcategoryId: null } : { category: cat, subcategoryId: sub }, "Categoria atualizada");
    }
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title="Categoria da compra"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="button" className="btn primary" disabled={busy || (similar && !matches)} onClick={save}>
            {busy ? "Salvando…" : "Salvar"}
          </button>
        </>
      }
    >
      <div className="modal-body">
        <div className="label">{purchase.description}</div>
        <div className="cat-pick" role="radiogroup" aria-label="Categoria">
          {PURCHASE_CATEGORIES.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={cat === c} className={cat === c ? "on" : ""} style={{ ["--c" as string]: COLOR[c] }} onClick={() => pickCat(c)}>
              <Icon name={ICON[c]} />
              {LABEL[c]}
            </button>
          ))}
        </div>
        <SubcategoryPick
          category={cat}
          value={sub}
          onChange={(id, n) => {
            setSub(id);
            setSubLabel(n ?? "");
          }}
        />
        <Switch
          checked={similar}
          onChange={setSimilar}
          label="As compras parecidas também"
          hint="Todas as compras com a palavra-chave abaixo, desta e das próximas faturas."
        />
        {similar && (
          <div>
            <input className="input" value={keyword} onChange={(e) => setKeyword(e.target.value)} aria-label="Palavra-chave" />
            {!matches && <small className="cat-warn">A palavra-chave precisa aparecer no nome desta compra.</small>}
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Subcategorias da categoria escolhida, com a opção de criar uma ali mesmo. */
function SubcategoryPick({ category, value, onChange }: { category: PurchaseCategory; value: string | null; onChange: (id: string | null, name?: string) => void }) {
  const router = useRouter();
  const { subcategories } = useApp();
  // criadas agora: aparecem antes de a página recarregar a lista do grupo
  const [created, setCreated] = useState<SubcategoryOpt[]>([]);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subs = [...subcategories, ...created.filter((c) => !subcategories.some((x) => x.id === c.id))]
    .filter((x) => x.category === category)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  async function create() {
    if (!name.trim()) return setError("Dê um nome à subcategoria");
    setBusy(true);
    setError(null);
    try {
      const s = await api<SubcategoryOpt>("POST", "/api/subcategories", { category, name: name.trim() });
      setCreated((x) => [...x, s]);
      onChange(s.id, s.name);
      setAdding(false);
      setName("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="field">
      <span>Subcategoria de {LABEL[category]} (opcional)</span>
      <div className="subcat-pick" role="radiogroup" aria-label="Subcategoria">
        <button type="button" role="radio" aria-checked={!value} className={!value ? "on" : ""} onClick={() => onChange(null)}>
          Nenhuma
        </button>
        {subs.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={value === x.id} className={value === x.id ? "on" : ""} onClick={() => onChange(x.id, x.name)}>
            {x.name}
          </button>
        ))}
        {!adding && (
          <button type="button" className="add" onClick={() => setAdding(true)}>
            <Icon name="plus" /> Nova
          </button>
        )}
      </div>
      {adding && (
        <div className="subcat-new">
          <input
            className="input"
            autoFocus
            value={name}
            maxLength={40}
            placeholder="Ex.: Estacionamento de shopping"
            aria-label="Nome da nova subcategoria"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                create();
              }
              if (e.key === "Escape") setAdding(false);
            }}
          />
          <button type="button" className="btn sm" onClick={() => setAdding(false)} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn sm primary" onClick={create} disabled={busy}>
            {busy ? "Criando…" : "Criar"}
          </button>
        </div>
      )}
      {error && <small className="cat-warn">{error}</small>}
    </div>
  );
}

/** Card "Subcategorias": as do grupo por categoria, para criar, renomear e excluir. */
function SubcategoriesCard() {
  const { subcategories, mutate } = useApp();
  const [name, setName] = useState("");
  const [parent, setParent] = useState<PurchaseCategory>("CARRO");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    if (await mutate("POST", "/api/subcategories", { category: parent, name: name.trim() }, "Subcategoria criada")) setName("");
    setBusy(false);
  }
  async function rename() {
    if (!editing?.name.trim()) return;
    setBusy(true);
    if (await mutate("PATCH", `/api/subcategories/${editing.id}`, { name: editing.name.trim() }, "Subcategoria renomeada")) setEditing(null);
    setBusy(false);
  }
  async function remove(x: SubcategoryOpt) {
    if (!confirm(`Excluir a subcategoria ${x.name}? As compras dela continuam em ${label(x.category)}.`)) return;
    setBusy(true);
    await mutate("DELETE", `/api/subcategories/${x.id}`, undefined, "Subcategoria excluída");
    setBusy(false);
  }

  const groups = PURCHASE_CATEGORIES.map((c) => ({ c, subs: subcategories.filter((x) => x.category === c) })).filter((g) => g.subs.length > 0);

  return (
    <section className="panel ct-card">
      <div>
        <h2>Subcategorias</h2>
        <p className="ct-hint">Detalhe uma categoria do jeito da sua casa, como Carro e gasolina › Estacionamento. Escolha a subcategoria na gaveta de cada compra.</p>
      </div>
      <form className="subcat-form" onSubmit={add}>
        <select className="input" value={parent} onChange={(e) => setParent(e.target.value as PurchaseCategory)} aria-label="Categoria de cima">
          {PURCHASE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {LABEL[c]}
            </option>
          ))}
        </select>
        <input className="input" value={name} maxLength={40} placeholder="Nova subcategoria" aria-label="Nome da nova subcategoria" onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="btn primary" disabled={busy || !name.trim()}>
          Criar
        </button>
      </form>
      {groups.length === 0 ? (
        <p className="ct-hint">Nenhuma subcategoria ainda.</p>
      ) : (
        <div className="subcat-groups">
          {groups.map((g) => (
            <div key={g.c}>
              <span className="ct-eyebrow">
                <Icon name={ICON[g.c]} /> {LABEL[g.c]}
              </span>
              <ul className="ct-rules">
                {g.subs.map((x) =>
                  editing?.id === x.id ? (
                    <li key={x.id}>
                      <input
                        className="input ct-grow"
                        autoFocus
                        value={editing.name}
                        maxLength={40}
                        aria-label={`Novo nome de ${x.name}`}
                        onChange={(e) => setEditing({ id: x.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") rename();
                          if (e.key === "Escape") setEditing(null);
                        }}
                      />
                      <button type="button" className="btn sm" onClick={() => setEditing(null)} disabled={busy}>
                        Cancelar
                      </button>
                      <button type="button" className="btn sm primary" onClick={rename} disabled={busy}>
                        Salvar
                      </button>
                    </li>
                  ) : (
                    <li key={x.id}>
                      <span className="ct-grow">{x.name}</span>
                      <button type="button" className="icon-btn" aria-label={`Renomear ${x.name}`} title="Renomear" onClick={() => setEditing({ id: x.id, name: x.name })}>
                        <Icon name="pencil" />
                      </button>
                      <button type="button" className="icon-btn" aria-label={`Excluir ${x.name}`} title="Excluir" onClick={() => remove(x)} disabled={busy}>
                        <Icon name="trash" />
                      </button>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
