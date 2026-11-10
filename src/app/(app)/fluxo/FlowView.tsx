"use client";

import { useApp } from "@/components/AppProvider";
import { brl } from "@/lib/money";
import { monthShortLabel } from "@/lib/month";

interface Row {
  month: number;
  salary: number;
  casa: number;
  pessoais: number;
  dia: number;
  sobra: number;
}

export function FlowView({ month, months }: { month: number; months: Row[] }) {
  const { setMonth } = useApp();
  const max = Math.max(1, ...months.map((r) => Math.max(r.salary, r.casa + r.pessoais + r.dia)));
  const totals = months.reduce(
    (a, r) => ({ in: a.in + r.salary, out: a.out + r.casa + r.pessoais + r.dia, sobra: a.sobra + r.sobra }),
    { in: 0, out: 0, sobra: 0 },
  );

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Fluxo de caixa</h1>
          <p>Suas entradas e saídas previstas nos 12 meses ao redor do mês selecionado. Clique num mês para abri-lo.</p>
        </div>
      </section>

      <div className="grid-3">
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

      <section className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", gap: 16 }} className="label">
          <span><span className="dot" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: "var(--green)", marginRight: 6 }} />Entradas</span>
          <span><span className="dot" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: "var(--blue)", marginRight: 6 }} />Saídas</span>
        </div>
        <div className="bar-chart">
          {months.map((r) => {
            const out = r.casa + r.pessoais + r.dia;
            return (
              <div key={r.month} className={`bar-col ${r.month === month ? "on" : ""}`} onClick={() => setMonth(r.month)} title={`${monthShortLabel(r.month)}: entra ${brl(r.salary)}, sai ${brl(out)}`}>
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

      <section className="panel" style={{ padding: 16 }}>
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
                <tr key={r.month} onClick={() => setMonth(r.month)} style={{ cursor: "pointer", fontWeight: r.month === month ? 700 : undefined }}>
                  <td>{monthShortLabel(r.month)}</td>
                  <td className="num">{brl(r.salary)}</td>
                  <td className="num">{brl(r.casa)}</td>
                  <td className="num">{brl(r.pessoais)}</td>
                  <td className="num">{brl(r.dia)}</td>
                  <td className="num money" style={{ color: r.sobra < 0 ? "var(--red)" : "var(--green)" }}>{brl(r.sobra)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
