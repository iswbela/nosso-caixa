"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import { MoneyInput } from "@/components/ui";
import { CURRENCIES, CURRENCY_LABEL, CURRENCY_SYMBOL, FOREIGN, fmtBps, fmtCur, fmtRate, rateOf, toBRL, type Currency, type Fx } from "@/lib/fx";
import { brl } from "@/lib/money";
import { monthLabel, monthShortLabel } from "@/lib/month";
import {
  chosenOption,
  COST_PER_LABEL,
  detailCurrencies,
  detailsCost,
  firstMonthCovering,
  itemAmount,
  monthTotal,
  optionCost,
  type CostPer,
  type PlanCostItem,
  type PlanDetails,
  type PlanMonth,
  type PlanOption,
} from "@/lib/plan";

const uid = () => Math.random().toString(36).slice(2, 10);
const WEEK_PRESETS = [4, 8, 12, 16, 24];
export const TRIP_PRESETS: { label: string; per: CostPer }[] = [
  { label: "Passagens", per: "TOTAL" },
  { label: "Hotel", per: "DAY" },
  { label: "Comida", per: "DAY" },
  { label: "Transporte", per: "DAY" },
  { label: "Passeios", per: "TOTAL" },
  { label: "Seguro viagem", per: "TOTAL" },
];
export const EXCHANGE_PRESETS: { label: string; per: CostPer }[] = [
  { label: "Passagem aérea", per: "TOTAL" },
  { label: "Seguro saúde", per: "TOTAL" },
  { label: "Visto", per: "TOTAL" },
  { label: "Custo de vida", per: "WEEK" },
  { label: "Passeios", per: "TOTAL" },
];

const weeksLabel = (w: number) => `${w} ${w === 1 ? "semana" : "semanas"}`;
const fxTime = (at: string) =>
  new Date(at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function CurrencySelect({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  return (
    <select className="input" value={value} aria-label="Moeda" onChange={(e) => onChange(e.target.value as Currency)}>
      {CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {CURRENCY_SYMBOL[c]} · {CURRENCY_LABEL[c]}
        </option>
      ))}
    </select>
  );
}

/** "≈ R$ 12.345,67 hoje" para um valor em moeda estrangeira; nada para valores já em real. */
function Approx({ cents, currency, fx, marginBps }: { cents: number; currency: Currency; fx: Fx; marginBps: number }) {
  if (currency === "BRL" || cents <= 0) return <span />;
  const v = toBRL(cents, currency, fx.rates, marginBps);
  return <span className="label">{v == null ? "Sem cotação agora: o valor em reais aparece quando ela voltar." : `≈ ${brl(v)} pela cotação de hoje`}</span>;
}

/** Linha com a cotação de cada moeda usada e de quando ela é. */
export function FxLine({ fx, currencies, marginBps = 0 }: { fx: Fx; currencies: Currency[]; marginBps?: number }) {
  const used = currencies.filter((c) => c !== "BRL");
  if (used.length === 0) return null;
  return (
    <p className="fx-line">
      {used.map((c) => {
        const r = rateOf(fx.rates, c);
        return (
          <span key={c}>
            {CURRENCY_SYMBOL[c]} 1 = <b>{r == null ? "sem cotação" : fmtRate(r)}</b>
          </span>
        );
      })}
      {marginBps > 0 && <span>+ {fmtBps(marginBps)} de margem</span>}
      <span className="muted">{fx.at ? `${fx.stale ? "Última cotação guardada" : "Cotação"} de ${fxTime(fx.at)}` : "Cotação indisponível no momento"}</span>
    </p>
  );
}

/** Margem sobre a cotação (IOF, spread), digitada em %. */
export function MarginField({ value, onChange }: { value: number; onChange: (bps: number) => void }) {
  return (
    <label className="field" style={{ maxWidth: 260 }}>
      <span>Margem sobre a cotação (%)</span>
      <input
        className="input"
        type="number"
        inputMode="decimal"
        min={0}
        max={30}
        step={0.1}
        value={value ? value / 100 : ""}
        placeholder="0"
        onChange={(e) => onChange(Math.min(3000, Math.max(0, Math.round(Number(e.target.value.replace(",", ".")) * 100) || 0)))}
      />
      <small>IOF e spread do banco ou da agência. Ex.: 3,5.</small>
    </label>
  );
}

/** Opções de intercâmbio: destino, agência, duração e preço, cada uma na sua moeda. */
export function OptionsEditor({ details, onChange, fx }: { details: PlanDetails; onChange: (d: PlanDetails) => void; fx: Fx }) {
  const set = (id: string, patch: Partial<PlanOption>) => onChange({ ...details, options: details.options.map((o) => (o.id === id ? { ...o, ...patch } : o)) });
  const add = (from?: PlanOption) => {
    const last = from ?? details.options[details.options.length - 1];
    const o: PlanOption = { id: uid(), destination: last?.destination ?? "", agency: from?.agency ?? "", weeks: last?.weeks ?? 4, currency: last?.currency ?? "EUR", price: from?.price ?? 0 };
    onChange({ ...details, options: [...details.options, o], chosenId: details.chosenId ?? o.id });
  };
  const remove = (id: string) => {
    const options = details.options.filter((o) => o.id !== id);
    onChange({ ...details, options, chosenId: details.chosenId === id ? (options[0]?.id ?? null) : details.chosenId });
  };
  return (
    <>
      {details.options.map((o) => {
        const on = details.chosenId === o.id;
        return (
          <div className={`plan-item ${on ? "on" : ""}`} key={o.id}>
            <div className="cols">
              <label className="field">
                <span>Destino</span>
                <input className="input" value={o.destination} maxLength={60} placeholder="Londres" onChange={(e) => set(o.id, { destination: e.target.value })} />
              </label>
              <label className="field">
                <span>Agência ou escola</span>
                <input className="input" value={o.agency} maxLength={60} placeholder="Opcional" onChange={(e) => set(o.id, { agency: e.target.value })} />
              </label>
              <label className="field">
                <span>Semanas</span>
                <input
                  className="input"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={156}
                  value={o.weeks || ""}
                  onChange={(e) => set(o.id, { weeks: Math.min(156, Math.max(0, Math.round(Number(e.target.value)) || 0)) })}
                />
              </label>
              <label className="field">
                <span>Moeda</span>
                <CurrencySelect value={o.currency} onChange={(c) => set(o.id, { currency: c })} />
              </label>
              <label className="field">
                <span>Preço do pacote</span>
                <MoneyInput value={o.price} prefix={CURRENCY_SYMBOL[o.currency]} onChange={(v) => set(o.id, { price: v })} />
              </label>
            </div>
            <div className="choices" role="group" aria-label="Duração">
              {WEEK_PRESETS.map((w) => (
                <button key={w} type="button" className={`choice sm ${o.weeks === w ? "on" : ""}`} aria-pressed={o.weeks === w} onClick={() => set(o.id, { weeks: w })}>
                  {weeksLabel(w)}
                </button>
              ))}
            </div>
            <div className="foot">
              <Approx cents={o.price} currency={o.currency} fx={fx} marginBps={details.marginBps} />
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <button type="button" className={`btn sm ${on ? "primary" : ""}`} aria-pressed={on} onClick={() => onChange({ ...details, chosenId: o.id })}>
                  {on ? "Opção do plano" : "Usar no plano"}
                </button>
                <button type="button" className="btn ghost sm" onClick={() => add(o)}>
                  <Icon name="copy" /> Duplicar
                </button>
                <button type="button" className="btn ghost danger sm" onClick={() => remove(o.id)}>
                  <Icon name="trash" /> Remover
                </button>
              </div>
            </div>
          </div>
        );
      })}
      <div className="choices">
        <button type="button" className="choice add" onClick={() => add()}>
          + {details.options.length ? "Outra opção" : "Adicionar a primeira opção"}
        </button>
      </div>
    </>
  );
}

/** Itens do orçamento: cada um na sua moeda, cobrado uma vez, por dia ou por semana. */
export function ItemsEditor({
  items,
  onChange,
  days,
  presets,
  fx,
  marginBps,
}: {
  items: PlanCostItem[];
  onChange: (items: PlanCostItem[]) => void;
  /** dias de viagem usados para mostrar o total de cada item (0 = não mostrar) */
  days: number;
  presets: { label: string; per: CostPer }[];
  fx: Fx;
  marginBps: number;
}) {
  const set = (id: string, patch: Partial<PlanCostItem>) => onChange(items.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const add = (label: string, per: CostPer) => onChange([...items, { id: uid(), label, amount: 0, currency: items[items.length - 1]?.currency ?? "BRL", per }]);
  const free = presets.filter((p) => !items.some((i) => i.label === p.label));
  return (
    <>
      {items.map((i) => (
        <div className="plan-item" key={i.id}>
          <div className="cols">
            <label className="field">
              <span>O que é</span>
              <input className="input" value={i.label} maxLength={60} onChange={(e) => set(i.id, { label: e.target.value })} />
            </label>
            <label className="field">
              <span>Moeda</span>
              <CurrencySelect value={i.currency} onChange={(c) => set(i.id, { currency: c })} />
            </label>
            <label className="field">
              <span>Valor</span>
              <MoneyInput value={i.amount} prefix={CURRENCY_SYMBOL[i.currency]} onChange={(v) => set(i.id, { amount: v })} />
            </label>
            <label className="field">
              <span>Cobrança</span>
              <select className="input" value={i.per} onChange={(e) => set(i.id, { per: e.target.value as CostPer })}>
                {(Object.keys(COST_PER_LABEL) as CostPer[]).map((p) => (
                  <option key={p} value={p}>
                    {COST_PER_LABEL[p]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="foot">
            {i.per !== "TOTAL" && days <= 0 ? (
              <span className="label">Informe a duração para calcular o total.</span>
            ) : (
              <Approx cents={itemAmount(i, days)} currency={i.currency} fx={fx} marginBps={marginBps} />
            )}
            <button type="button" className="btn ghost danger sm" onClick={() => onChange(items.filter((x) => x.id !== i.id))}>
              <Icon name="trash" /> Remover
            </button>
          </div>
        </div>
      ))}
      <div className="choices">
        {free.map((p) => (
          <button key={p.label} type="button" className="choice add" onClick={() => add(p.label, p.per)}>
            + {p.label}
          </button>
        ))}
        <button type="button" className="choice add" onClick={() => add("", "TOTAL")}>
          + Outro custo
        </button>
      </div>
    </>
  );
}

/** Conversor rápido: digita em moeda estrangeira e vê em reais pela cotação do dia. */
export function FxConverter({ fx }: { fx: Fx }) {
  const [cur, setCur] = useState<Currency>("EUR");
  const [cents, setCents] = useState(100000);
  const v = toBRL(cents, cur, fx.rates);
  return (
    <section className="panel card fx-card">
      <div className="card-title">Câmbio de hoje</div>
      <div className="fx-conv">
        <label className="field">
          <span>Moeda</span>
          <select className="input" value={cur} aria-label="Moeda" onChange={(e) => setCur(e.target.value as Currency)}>
            {FOREIGN.map((c) => (
              <option key={c} value={c}>
                {CURRENCY_SYMBOL[c]} · {CURRENCY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Valor</span>
          <MoneyInput value={cents} prefix={CURRENCY_SYMBOL[cur]} onChange={setCents} />
        </label>
        <div className="fx-out">
          <span className="label">Em reais</span>
          <b>{v == null ? "Sem cotação" : brl(v)}</b>
        </div>
      </div>
      <FxLine fx={fx} currencies={[...FOREIGN]} />
    </section>
  );
}

/**
 * Quadro de custos do plano: compara as opções de intercâmbio (quanto custa hoje, se cabe no mês
 * selecionado e a partir de quando cabe), detalha os itens e mostra o câmbio usado.
 */
export function CostBoard({
  details,
  fx,
  months,
  countLikely,
  selected,
  from,
  cost,
  editHref,
  onChoose,
}: {
  details: PlanDetails;
  fx: Fx;
  /** projeção até o fim do horizonte */
  months: PlanMonth[];
  countLikely: boolean;
  /** mês em foco no gráfico */
  selected: number;
  /** primeiro mês em que o plano pode acontecer */
  from: number;
  cost: number | null;
  editHref: string;
  onChoose: (id: string, cost: number | null) => void;
}) {
  const sel = months.find((m) => m.month === selected) ?? months[months.length - 1];
  const have = sel ? monthTotal(sel, countLikely) : 0;
  const chosen = chosenOption(details);
  const days = chosen ? chosen.weeks * 7 : details.days;
  const rows = details.options
    .map((o) => ({ o, c: optionCost(details, o, fx.rates) }))
    .sort((a, b) => (a.c?.total ?? Infinity) - (b.c?.total ?? Infinity));
  const fits = rows.filter((r) => r.c && have >= r.c.total).length;
  const currencies = detailCurrencies(details);
  // se as moedas estrangeiras subirem 10%
  const up = currencies.length ? detailsCost(details, Object.fromEntries(Object.entries(fx.rates).map(([k, v]) => [k, (v ?? 0) * 1.1]))) : null;

  return (
    <section className="panel card">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "8px 20px", marginBottom: 6 }}>
        <div className="card-title">{rows.length ? "Opções de intercâmbio" : "Orçamento da viagem"}</div>
        <Link className="btn sm" href={editHref}>
          <Icon name="pencil" /> {rows.length ? "Editar opções e custos" : "Editar orçamento"}
        </Link>
      </div>

      {rows.length > 0 && (
        <>
          <p className="muted" style={{ marginBottom: 10 }}>
            Com os <b style={{ color: "var(--text)" }}>{brl(have)}</b> previstos para {monthLabel(selected).toLowerCase()},{" "}
            {fits === 0 ? "nenhuma opção cabe ainda" : fits === rows.length ? (rows.length === 1 ? "a opção cabe" : `as ${rows.length} opções cabem`) : `${fits === 1 ? "cabe 1" : `cabem ${fits}`} das ${rows.length} opções`}. Toque em outro mês do
            gráfico para comparar.
          </p>
          <div className="table-wrap">
            <table className="table opt-table">
              <thead>
                <tr>
                  <th>Destino</th>
                  <th>Duração</th>
                  <th className="num">Pacote</th>
                  <th className="num">Total hoje</th>
                  <th>Em {monthShortLabel(selected)}</th>
                  <th>Cabe a partir de</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map(({ o, c }) => {
                  const on = details.chosenId === o.id;
                  const fit = c ? firstMonthCovering(months, c.total, countLikely, from) : null;
                  return (
                    <tr key={o.id} className={on ? "on" : ""}>
                      <td>
                        <b>{o.destination}</b>
                        {o.agency && <span className="label" style={{ display: "block" }}>{o.agency}</span>}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>{weeksLabel(o.weeks)}</td>
                      <td className="num">{fmtCur(o.price, o.currency)}</td>
                      <td className="num">
                        {c ? (
                          <>
                            <b>{brl(c.total)}</b>
                            {c.extras > 0 && <span className="label" style={{ display: "block" }}>{brl(c.pack)} + {brl(c.extras)}</span>}
                          </>
                        ) : (
                          "Sem cotação"
                        )}
                      </td>
                      <td>{c && <span className={`pill ${have >= c.total ? "green" : "red"}`}>{have >= c.total ? `Sobram ${brl(have - c.total)}` : `Faltam ${brl(c.total - have)}`}</span>}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{c ? (fit != null ? monthLabel(fit) : "Não cabe no horizonte") : ""}</td>
                      <td className="num">
                        {on ? (
                          <span className="pill blue">Opção do plano</span>
                        ) : (
                          <button className="btn sm" onClick={() => onChoose(o.id, c?.total ?? null)}>
                            Usar no plano
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {details.items.length > 0 && (
        <div style={{ marginTop: rows.length ? 18 : 6 }}>
          {rows.length > 0 && <div className="card-title">Outros custos{chosen ? ` · ${chosen.destination}, ${weeksLabel(chosen.weeks)}` : ""}</div>}
          {rows.length === 0 && details.days > 0 && <p className="muted">{details.days} {details.days === 1 ? "dia" : "dias"} de viagem.</p>}
          <div style={{ marginTop: 4 }}>
            {details.items.map((i) => {
              const amount = itemAmount(i, days);
              const v = toBRL(amount, i.currency, fx.rates, details.marginBps);
              const times = i.per === "DAY" ? `${days} ${days === 1 ? "dia" : "dias"}` : `${Math.ceil(days / 7)} ${Math.ceil(days / 7) === 1 ? "semana" : "semanas"}`;
              return (
                <div className="sum-row" key={i.id}>
                  <span className="t">
                    {i.label}
                    {(i.per !== "TOTAL" || i.currency !== "BRL") && (
                      <span className="label" style={{ display: "block" }}>
                        {i.per === "TOTAL" ? fmtCur(i.amount, i.currency) : `${fmtCur(i.amount, i.currency)} ${COST_PER_LABEL[i.per].toLowerCase()} × ${times}`}
                      </span>
                    )}
                  </span>
                  <span className="money">{v == null ? "Sem cotação" : brl(v)}</span>
                </div>
              );
            })}
            {cost != null && (
              <div className="sum-row" style={{ borderBottom: 0, fontWeight: 700 }}>
                <span className="t" style={{ color: "var(--text)" }}>Custo total hoje</span>
                <span className="money">{brl(cost)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {currencies.length > 0 && (
        <div className="fx-box">
          <FxLine fx={fx} currencies={currencies} marginBps={details.marginBps} />
          {cost != null && up != null && up > cost && (
            <p className="muted">
              O custo acompanha a cotação de cada dia. Se {currencies.length === 1 ? "a cotação subir" : "as cotações subirem"} 10%, ele vai para{" "}
              <b style={{ color: "var(--text)" }}>{brl(up)}</b> ({brl(up - cost)} a mais).
            </p>
          )}
        </div>
      )}
    </section>
  );
}
