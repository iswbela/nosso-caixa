"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Icon } from "@/components/Icons";
import { Amount } from "@/components/ui";
import { brl, money, pct } from "@/lib/money";
import { MONTHS, MONTHS_SHORT, monthLabel, monthShortLabel, monthYear } from "@/lib/month";

interface Row {
  month: number;
  /** false = antes do início do acompanhamento: fica fora dos totais */
  tracked: boolean;
  salary: number;
  casa: number;
  pessoais: number;
  dia: number;
  sobra: number;
}

interface Totals {
  in: number;
  out: number;
  sobra: number;
}

const INFO = "Entradas e saídas previstas nos 12 meses ao redor do mês aberto. Meses antes do início do acompanhamento ficam fora da sobra acumulada.";
const UNTRACKED = "Sem despesas registradas";

const outOf = (r: Row) => r.casa + r.pessoais + r.dia;
/** "+R$ 1.209,90" | "−R$ 1.032,40" */
const signed = (cents: number) => (cents === 0 ? brl(0) : `${cents < 0 ? "−" : "+"}${brl(Math.abs(cents))}`);
const sobraColor = (cents: number) => (cents < 0 ? "var(--red)" : "var(--green)");
/** "Entra 4.800,00 · sai 3.590,10" */
const flowLine = (r: Row) =>
  r.tracked ? `${r.salary > 0 ? `Entra ${money(r.salary)}` : "Sem entradas"} · sai ${money(outOf(r))}` : `${UNTRACKED} · fora da conta`;

/** Totais só dos meses acompanhados: antes do início, só a renda é conhecida. */
function totalsOf(months: Row[]): Totals {
  return months
    .filter((r) => r.tracked)
    .reduce<Totals>((a, r) => ({ in: a.in + r.salary, out: a.out + outOf(r), sobra: a.sobra + r.sobra }), { in: 0, out: 0, sobra: 0 });
}

/** Aviso de onde a conta começa, quando algum mês da janela ficou de fora. */
function sinceNote(months: Row[], since: number | null): string | null {
  if (since == null || months.every((r) => r.tracked)) return null;
  return `Contando a partir de ${monthLabel(since).toLowerCase()}, quando começam as despesas registradas.`;
}

export function FlowView({ month, months, since }: { month: number; months: Row[]; since: number | null }) {
  const { setMonth } = useApp();
  const max = Math.max(1, ...months.map((r) => Math.max(r.salary, outOf(r))));
  const totals = totalsOf(months);
  const note = sinceNote(months, since);

  return (
    <>
      <FlowMobile month={month} months={months} max={max} totals={totals} note={note} />

      <section className="panel page-head desk-only">
        <div>
          <h1>Fluxo de caixa</h1>
          <p>Suas entradas e saídas previstas nos 12 meses ao redor do mês selecionado. Clique num mês para abri-lo.</p>
          {note && <p className="label" style={{ marginTop: 4 }}>{note} Os meses anteriores aparecem apagados e ficam fora dos totais.</p>}
        </div>
      </section>

      <div className="grid-3 desk-only">
        <div className="panel stat">
          <div className="label">Entradas (12 meses)</div>
          <div className="v" style={{ color: "var(--green)" }}>{brl(totals.in)}</div>
        </div>
        <div className="panel stat">
          <div className="label">Saídas (12 meses)</div>
          <div className="v">{brl(totals.out)}</div>
        </div>
        <div className="panel stat">
          <div className="label">Sobra acumulada</div>
          <div className="v" style={{ color: totals.sobra < 0 ? "var(--red)" : undefined }}>{brl(totals.sobra)}</div>
        </div>
      </div>

      <section className="panel desk-only" style={{ padding: 20 }}>
        <div style={{ display: "flex", gap: 16 }} className="label">
          <span><span className="dot" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: "var(--green)", marginRight: 6 }} />Entradas</span>
          <span><span className="dot" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: "var(--blue)", marginRight: 6 }} />Saídas</span>
        </div>
        <div className="bar-chart">
          {months.map((r) => {
            const out = outOf(r);
            return (
              <div
                key={r.month}
                className={`bar-col ${r.month === month ? "on" : ""}`}
                onClick={() => setMonth(r.month)}
                style={r.tracked ? undefined : { opacity: 0.35 }}
                title={r.tracked ? `${monthShortLabel(r.month)}: entra ${brl(r.salary)}, sai ${brl(out)}` : `${monthShortLabel(r.month)}: sem despesas registradas, fora da conta`}
              >
                <div className="bar-pair">
                  <div style={{ height: `${(r.salary / max) * 100}%`, background: "var(--green)" }} />
                  <div style={{ height: `${(out / max) * 100}%`, background: "var(--blue)" }} />
                </div>
                <span>{monthShortLabel(r.month)}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel desk-only" style={{ padding: 16 }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Mês</th>
                <th className="num">Entradas</th>
                <th className="num">Parte da casa</th>
                <th className="num">Contas pessoais</th>
                <th className="num">Dia a dia</th>
                <th className="num">Sobra</th>
              </tr>
            </thead>
            <tbody>
              {months.map((r) => (
                <tr key={r.month} onClick={() => setMonth(r.month)} style={{ cursor: "pointer", fontWeight: r.month === month ? 700 : undefined, opacity: r.tracked ? 1 : 0.5 }}>
                  <td>{monthShortLabel(r.month)}</td>
                  <td className="num">{brl(r.salary)}</td>
                  {r.tracked ? (
                    <>
                      <td className="num">{brl(r.casa)}</td>
                      <td className="num">{brl(r.pessoais)}</td>
                      <td className="num">{brl(r.dia)}</td>
                      <td className="num money" style={{ color: r.sobra < 0 ? "var(--red)" : "var(--green)" }}>{brl(r.sobra)}</td>
                    </>
                  ) : (
                    <td className="num label" colSpan={4}>{UNTRACKED}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** Celular: resumo dos 12 meses, gráfico com o detalhe do mês tocado e a lista de meses. */
function FlowMobile({ month, months, max, totals, note }: { month: number; months: Row[]; max: number; totals: Totals; note: string | null }) {
  const { setMonth, toast } = useApp();
  // mês tocado no gráfico; vale só enquanto o mês aberto (e a janela de 12 meses) for o mesmo
  const [pick, setPick] = useState<{ base: number; month: number } | null>(null);
  const picked = pick && pick.base === month ? pick.month : month;
  const sel = months.find((r) => r.month === picked) ?? months[0];
  if (!sel) return null;

  const first = months[0];
  const last = months[months.length - 1];
  const period = `${MONTHS_SHORT[first.month % 12].toLowerCase()} ${monthYear(first.month)} a ${MONTHS_SHORT[last.month % 12].toLowerCase()} ${monthYear(last.month)}`;
  const years: { year: number; rows: Row[] }[] = [];
  for (const r of months) {
    const year = monthYear(r.month);
    const group = years[years.length - 1];
    if (group && group.year === year) group.rows.push(r);
    else years.push({ year, rows: [r] });
  }

  const neg = totals.sobra < 0;
  const outShare = totals.in > 0 ? (totals.out / totals.in) * 100 : 0;
  const sobraShare = totals.in > 0 ? (totals.sobra / totals.in) * 100 : 0;

  const selOut = outOf(sel);
  const selBase = Math.max(sel.salary, selOut, 1);
  const split = [
    { label: "Casa", v: sel.casa, c: "var(--navy)" },
    { label: "Pessoais", v: sel.pessoais, c: "var(--blue)" },
    { label: "Dia a dia", v: sel.dia, c: "var(--border-2)" },
  ];
  const segs = [...split, { label: "Sobra", v: Math.max(0, sel.sobra), c: "var(--green)" }].filter((g) => g.v > 0);

  return (
    <div className="m-only flow-m">
      <section className="panel card">
        <h1 className="card-title">Fluxo de caixa</h1>
        <div className="label hb-sub">
          {months.length} meses · {period}
          <button className="hb-info" onClick={() => toast(INFO)} aria-label="Como o fluxo é calculado" title={INFO}>
            i
          </button>
        </div>
        <div className="fx-total" style={neg ? { color: "var(--red)" } : undefined}>
          <Amount cents={totals.sobra} size="xl" />
        </div>
        <div className={`trend ${neg ? "neg" : ""}`}>
          <Icon name={neg ? "trendDown" : "trend"} />
          Sobra acumulada{!neg && totals.in > 0 ? ` · ${pct(sobraShare)} das entradas` : ""}
        </div>
        {note && <div className="label" style={{ marginTop: 4 }}>{note}</div>}
        <div
          className={`fx-bar ${totals.in === 0 && totals.out === 0 ? "empty" : ""}`}
          role="img"
          aria-label={`Saídas ${brl(totals.out)} de ${brl(totals.in)} em entradas`}
        >
          {totals.out > 0 && <i style={{ flex: `${totals.out} 1 0`, background: "var(--blue)" }} />}
          {totals.sobra > 0 && <i style={{ flex: `${totals.sobra} 1 0`, background: "var(--green)" }} />}
        </div>
        <div className="fx-pair">
          <div>
            <div className="label"><span className="fx-dot" style={{ background: "var(--green)" }} />Entradas</div>
            <b>{brl(totals.in)}</b>
          </div>
          <div>
            <div className="label">
              <span className="fx-dot" style={{ background: "var(--blue)" }} />
              Saídas{totals.in > 0 ? ` · ${pct(outShare)}` : ""}
            </div>
            <b>{brl(totals.out)}</b>
          </div>
        </div>
      </section>

      <section className="panel card">
        <div className="fx-head">
          <h2 className="card-title">Mês a mês</h2>
          <div className="label fx-legend">
            <span><span className="fx-dot" style={{ background: "var(--green)" }} />Entradas</span>
            <span><span className="fx-dot" style={{ background: "var(--blue)" }} />Saídas</span>
          </div>
        </div>
        <div className="fx-cols">
          {months.map((r) => {
            const out = outOf(r);
            const on = r.month === sel.month;
            return (
              <button
                key={r.month}
                className={`fx-col ${on ? "on" : ""}`}
                style={r.tracked ? undefined : { opacity: 0.35 }}
                onClick={() => setPick({ base: month, month: r.month })}
                aria-pressed={on}
                aria-label={r.tracked ? `${monthLabel(r.month)}: entra ${brl(r.salary)}, sai ${brl(out)}` : `${monthLabel(r.month)}: sem despesas registradas`}
              >
                <span className="fx-bars">
                  <i style={{ height: `${(r.salary / max) * 100}%`, background: "var(--green)" }} />
                  <i style={{ height: `${(out / max) * 100}%`, background: "var(--blue)" }} />
                </span>
                <span className="fx-m">{MONTHS_SHORT[r.month % 12]}</span>
              </button>
            );
          })}
        </div>
        <div className="fx-years" style={{ gridTemplateColumns: years.map((y) => `${y.rows.length}fr`).join(" ") }} aria-hidden="true">
          {years.map((y) => (
            <span key={y.year}>{y.year}</span>
          ))}
        </div>

        <div className="fx-detail" aria-live="polite">
          <div className="fx-detail-head">
            <div>
              <b>{monthLabel(sel.month)}</b>
              <span className="label">{flowLine(sel)}</span>
            </div>
            {sel.tracked && (
              <div>
                <b style={{ color: sobraColor(sel.sobra) }}>{signed(sel.sobra)}</b>
                <span className="label">sobra do mês</span>
              </div>
            )}
          </div>
          <div className={`fx-seg ${segs.length === 0 ? "empty" : ""}`}>
            {segs.map((g) => (
              <i key={g.label} style={{ flex: `${g.v / selBase} 1 0`, background: g.c }} />
            ))}
          </div>
          <div className="fx-split">
            {split.map((g) => (
              <div key={g.label}>
                <div className="label"><span className="fx-dot" style={{ background: g.c }} />{g.label}</div>
                <b>{brl(g.v)}</b>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel fx-list">
        <div className="fx-list-head">
          <h2 className="card-title">Todos os meses</h2>
          <span className="label">sobra do mês</span>
        </div>
        {years.map((y) => (
          <div key={y.year}>
            <h3 className="fx-year">{y.year}</h3>
            {y.rows.map((r) => (
              <button
                key={r.month}
                className={`fx-row ${r.month === month ? "on" : ""}`}
                style={r.tracked ? undefined : { opacity: 0.55 }}
                onClick={() => setMonth(r.month)}
                aria-current={r.month === month ? "true" : undefined}
              >
                <span className="fx-row-main">
                  <span className="fx-row-top">
                    <b>{MONTHS[r.month % 12]}</b>
                    {r.tracked ? <b style={{ color: sobraColor(r.sobra) }}>{signed(r.sobra)}</b> : <span className="label">—</span>}
                  </span>
                  <span className="label">{flowLine(r)}</span>
                </span>
                <Icon name="right" />
              </button>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
