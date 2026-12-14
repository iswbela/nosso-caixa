"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount, Modal, SearchBox, Switch } from "@/components/ui";
import {
  PURCHASE_CATEGORIES,
  PURCHASE_CATEGORY_COLOR as COLOR,
  PURCHASE_CATEGORY_ICON as ICON,
  PURCHASE_CATEGORY_LABEL as LABEL,
  isPurchaseCategory,
  normalize,
  suggestKeyword,
  type PurchaseCategory,
} from "@/lib/categories";
import { brl, pct } from "@/lib/money";
import { monthLabel, monthShortLabel } from "@/lib/month";
import { matchesQuery } from "@/lib/search";

type View = "mine" | "invoice";
type Slice = { key: PurchaseCategory; amount: number };
type MonthRow = { month: number; mine: Slice[]; invoice: Slice[] };
type Purchase = {
  id: string;
  description: string;
  day: string;
  installment: string;
  category: PurchaseCategory;
  manual: string | null;
  auto: PurchaseCategory;
  mine: number;
  invoice: number;
};
type Rule = { id: string; keyword: string; category: string };

const label = (k: string) => (isPurchaseCategory(k) ? LABEL[k] : k);
const icon = (k: string) => (isPurchaseCategory(k) ? ICON[k] : "dots");

/** "12/12" */
function shortDay(day: string) {
  const [, mo, d] = day.split("-");
  return `${d}/${mo}`;
}

export function CategoriesView({ month, months, purchases, rules }: { month: number; months: MonthRow[]; purchases: Purchase[]; rules: Rule[] }) {
  const { setMonth, mutate } = useApp();
  const [view, setView] = useState<View>("mine");
  const [sel, setSel] = useState<PurchaseCategory | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Purchase | null>(null);

  const cur = months.find((r) => r.month === month);
  const slices = cur?.[view] ?? [];
  const total = slices.reduce((s, i) => s + i.amount, 0);
  const max = Math.max(1, ...slices.map((i) => i.amount));
  const value = (p: Purchase) => p[view];
  const list = purchases.filter((p) => value(p) > 0 && (!sel || p.category === sel) && matchesQuery(p.description, query));
  const listTotal = list.reduce((s, p) => s + value(p), 0);
  const others = purchases.filter((p) => value(p) > 0 && p.category === "OUTROS").length;

  // histórico: total do mês ou só da categoria escolhida
  const hist = months.map((r) => ({ month: r.month, amount: r[view].filter((i) => !sel || i.key === sel).reduce((s, i) => s + i.amount, 0) }));
  const histMax = Math.max(1, ...hist.map((h) => h.amount));

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Categorias</h1>
          <p>Para onde foi o dinheiro do cartão em {monthLabel(month).toLowerCase()}. As compras entram sozinhas pelas palavras-chave.</p>
        </div>
        <div className="tabs" role="group" aria-label="O que somar">
          <button className={view === "mine" ? "on" : ""} aria-pressed={view === "mine"} onClick={() => setView("mine")}>
            Minha parte
          </button>
          <button className={view === "invoice" ? "on" : ""} aria-pressed={view === "invoice"} onClick={() => setView("invoice")}>
            Fatura inteira
          </button>
        </div>
      </section>

      <div className="cat-grid">
        <section className="panel card">
          <div className="card-title">
            {view === "mine" ? "Sua parte no mês" : "Faturas dos seus cartões"}
            <span className="sub">· {view === "mine" ? "sem o que é de outras pessoas" : "como está no banco"}</span>
          </div>
          <div style={{ marginTop: 10 }}>
            <Amount cents={total} size="md" />
          </div>
          {slices.length === 0 ? (
            <div className="empty">Nenhuma compra neste mês.</div>
          ) : (
            <ul className="cat-bars" aria-label="Gasto por categoria">
              {slices.map((it) => {
                const on = sel === it.key;
                const share = Math.round((it.amount / Math.max(1, total)) * 100);
                return (
                  <li key={it.key} style={{ ["--c" as string]: COLOR[it.key] }}>
                    <button
                      className={`cat-bar${on ? " on" : ""}${sel && !on ? " dim" : ""}`}
                      aria-pressed={on}
                      onClick={() => setSel(on ? null : it.key)}
                      title={`${LABEL[it.key]}: ${brl(it.amount)}`}
                    >
                      <span className="cat-ico">
                        <Icon name={ICON[it.key]} />
                      </span>
                      <span className="cat-name">{LABEL[it.key]}</span>
                      <span className="cat-val money">
                        {brl(it.amount)} <small>{share < 1 ? "<1%" : pct(share)}</small>
                      </span>
                      <span className="cat-track">
                        <span style={{ width: `${(it.amount / max) * 100}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {others > 0 && (
            <p className="cat-hint">
              {others} {others === 1 ? "compra ficou" : "compras ficaram"} em Outros: toque numa delas na lista para dar uma categoria, e as parecidas vão junto.
            </p>
          )}
        </section>

        <section className="panel card">
          <div className="card-title">
            {sel ? LABEL[sel] : "Total"} nos últimos meses
          </div>
          <div className="cat-cols" role="list" aria-label={`${sel ? LABEL[sel] : "Total"} por mês`} style={sel ? { ["--c" as string]: COLOR[sel] } : undefined}>
            {hist.map((h) => {
              const on = h.month === month;
              return (
                <button
                  key={h.month}
                  role="listitem"
                  className={`cat-col${on ? " on" : ""}`}
                  onClick={() => setMonth(h.month)}
                  aria-current={on ? "true" : undefined}
                  title={`${monthShortLabel(h.month)}: ${brl(h.amount)}`}
                  aria-label={`${monthShortLabel(h.month)}: ${brl(h.amount)}`}
                >
                  <span className="cat-col-v">{h.amount > 0 ? brl(h.amount).replace(/,\d\d$/, "") : "–"}</span>
                  <span className="cat-col-bar">
                    <span style={{ height: `${Math.max(h.amount > 0 ? 2 : 0, (h.amount / histMax) * 100)}%` }} />
                  </span>
                  <span className="cat-col-m">{monthShortLabel(h.month)}</span>
                </button>
              );
            })}
          </div>
          {sel && (
            <button className="btn" style={{ marginTop: 14 }} onClick={() => setSel(null)}>
              <Icon name="x" /> Ver todas as categorias
            </button>
          )}
        </section>
      </div>

      <section className="panel card">
        <div className="cat-list-head">
          <div className="card-title">
            {sel ? `Compras em ${LABEL[sel]}` : "Compras do mês"}
            <span className="sub">
              · {list.length} {list.length === 1 ? "compra" : "compras"} · {brl(listTotal)}
            </span>
          </div>
          <SearchBox value={query} onChange={setQuery} placeholder="Filtrar compras por texto" />
        </div>
        {list.length === 0 ? (
          <div className="empty">Nenhuma compra encontrada.</div>
        ) : (
          <ul className="cat-items">
            {list.map((p) => (
              <li key={p.id}>
                <span className="cat-item-desc">
                  <b>{p.description}</b>
                  <small>{[shortDay(p.day), p.installment].filter(Boolean).join(" · ")}</small>
                </span>
                <button className={`cat-chip${p.manual ? " manual" : ""}`} style={{ ["--c" as string]: COLOR[p.category] }} onClick={() => setEditing(p)} aria-label={`Categoria de ${p.description}: ${LABEL[p.category]}. Alterar`}>
                  <Icon name={ICON[p.category]} />
                  {LABEL[p.category]}
                  <Icon name="down" />
                </button>
                <span className="money cat-item-v">{brl(value(p))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel card">
        <div className="card-title">
          Suas palavras-chave
          <span className="sub">· vencem as que já vêm com o app (Araujo, PayPal, Enjoei, Uber, Netflix…)</span>
        </div>
        {rules.length === 0 ? (
          <p className="cat-hint">Ainda nenhuma. Ao mudar a categoria de uma compra e marcar “as parecidas também”, a palavra-chave aparece aqui.</p>
        ) : (
          <ul className="cat-rules">
            {rules.map((r) => (
              <li key={r.id}>
                <span className="cat-rule-k">“{r.keyword}”</span>
                <Icon name="right" />
                <span className="cat-rule-c">
                  <Icon name={icon(r.category)} /> {label(r.category)}
                </span>
                <button className="icon-btn" aria-label={`Apagar a palavra-chave ${r.keyword}`} onClick={() => mutate("DELETE", `/api/category-rules/${r.id}`, undefined, "Palavra-chave apagada")}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && <CategorySheet purchase={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Gaveta "Categoria da compra": escolhe a categoria e, se quiser, cria a palavra-chave para as parecidas. */
function CategorySheet({ purchase, onClose }: { purchase: Purchase; onClose: () => void }) {
  const { mutate } = useApp();
  const [cat, setCat] = useState<PurchaseCategory>(purchase.category);
  const [similar, setSimilar] = useState(true);
  const [keyword, setKeyword] = useState(() => suggestKeyword(purchase.description));
  const [busy, setBusy] = useState(false);
  const k = normalize(keyword);
  const matches = similar && k.length >= 2 && ` ${normalize(purchase.description)} `.includes(` ${k}`);

  async function save() {
    setBusy(true);
    let ok: boolean;
    if (similar) {
      ok = await mutate("POST", "/api/category-rules", { keyword, category: cat }, `Compras com “${k}” agora são ${LABEL[cat]}`);
      // a escolha só desta compra sairia na frente da palavra-chave: volta para o automático
      if (ok && purchase.manual) ok = await mutate("PATCH", `/api/purchases/${purchase.id}`, { category: null });
    } else {
      ok = await mutate("PATCH", `/api/purchases/${purchase.id}`, { category: cat === purchase.auto ? null : cat }, "Categoria atualizada");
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
            <button key={c} type="button" role="radio" aria-checked={cat === c} className={cat === c ? "on" : ""} style={{ ["--c" as string]: COLOR[c] }} onClick={() => setCat(c)}>
              <Icon name={ICON[c]} />
              {LABEL[c]}
            </button>
          ))}
        </div>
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
