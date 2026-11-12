"use client";

import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { MonthSelect, type IncomeData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { Avatar, MoneyInput } from "@/components/ui";
import { thirteenthIn } from "@/lib/finance";
import { brl, pct } from "@/lib/money";
import { isActive, monthLabel, monthShortLabel } from "@/lib/month";
import { TERMINATION_LABEL, type TerminationKindT } from "@/lib/termination";

interface TerminationRow {
  id: string;
  userId: string;
  incomeId: string | null;
  kind: TerminationKindT;
  date: string;
}

const brDate = (iso: string) => iso.split("-").reverse().join("/");

interface Summary {
  userId: string;
  income: number;
  share: number;
  sharePercent: number;
  dailyBudget: number;
  /** início escolhido pela pessoa (null = automático) */
  trackingStart: number | null;
  /** início automático: 1ª fatura importada dos cartões dela ou entrada no grupo */
  trackingAuto: number;
}

const MODES = [
  { k: "INCOME", t: "Proporcional à renda", d: "Quem ganha mais paga uma parte maior" },
  { k: "EQUAL", t: "Partes iguais", d: "Todos pagam o mesmo valor" },
  { k: "CUSTOM", t: "Percentual definido", d: "Você escolhe a porcentagem de cada um" },
] as const;

export function IncomeView({
  month,
  incomes,
  summary,
  splitMode,
  terminations,
}: {
  month: number;
  incomes: IncomeData[];
  summary: Summary[];
  splitMode: "INCOME" | "EQUAL" | "CUSTOM";
  terminations: TerminationRow[];
}) {
  const { openForm, person, viewerId, isOwner, mutate, people } = useApp();
  const mine = summary.find((s) => s.userId === viewerId);
  const [daily, setDaily] = useState(mine?.dailyBudget ?? 0);
  const [since, setSince] = useState(mine ? (mine.trackingStart ?? mine.trackingAuto) : month);
  const [custom, setCustom] = useState<Record<string, number>>(
    Object.fromEntries(summary.map((s) => [s.userId, s.sharePercent || Math.round(100 / summary.length)])),
  );
  const customSum = Object.values(custom).reduce((a, b) => a + b, 0);

  async function saveCustom() {
    for (const s of summary) await mutate("PATCH", `/api/members/${s.userId}`, { sharePercent: custom[s.userId] ?? 0 });
  }

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Nossa renda</h1>
          <p>Salários e outras entradas de cada pessoa em {monthLabel(month).toLowerCase()}.</p>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => openForm({ type: "income" })}>
            <Icon name="plus" /> Nova renda
          </button>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 6 }}>
            Renda por pessoa
          </div>
          {summary.map((s) => {
            const p = person(s.userId);
            const list = incomes.filter((i) => i.userId === s.userId);
            return (
              <div key={s.userId} style={{ marginTop: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  {p && <Avatar name={p.name} color={p.color} />}
                  <b style={{ flex: 1 }}>{s.userId === viewerId ? `${p?.name} (você)` : p?.name}</b>
                  <span className="money">{brl(s.income)}</span>
                </div>
                {list.length === 0 && <div className="label" style={{ padding: "6px 0" }}>Nenhuma renda cadastrada.</div>}
                {terminations
                  .filter((t) => t.userId === s.userId)
                  .map((t) => (
                    <div className="row" key={t.id}>
                      <span className="t">
                        <span className="pill amber">Demissão</span> {TERMINATION_LABEL[t.kind]}
                        <span className="label"> · último dia {brDate(t.date)}</span>
                      </span>
                      {(isOwner || t.userId === viewerId) && (
                        <button
                          className="btn sm ghost"
                          onClick={() =>
                            confirm("Desfazer a demissão? O salário volta a contar e as entradas da rescisão são apagadas.") &&
                            mutate("DELETE", `/api/terminations/${t.id}`, undefined, "Demissão desfeita")
                          }
                        >
                          Desfazer
                        </button>
                      )}
                    </div>
                  ))}
                {list.map((i) => {
                  const active = isActive(month, i.startMonth, i.endMonth);
                  const canEdit = isOwner || i.userId === viewerId;
                  const bonus = thirteenthIn(i, month);
                  const canTerminate = canEdit && !i.terminationId && !terminations.some((t) => t.incomeId === i.id) && i.endMonth == null;
                  return (
                    <div className="row" key={i.id} style={{ opacity: active ? 1 : 0.5 }}>
                      <span className="t">
                        {i.description}
                        <span className="label">
                          {" "}
                          · {i.endMonth == null ? `desde ${monthShortLabel(i.startMonth)}` : i.endMonth === i.startMonth ? `só ${monthShortLabel(i.startMonth)}` : `${monthShortLabel(i.startMonth)}–${monthShortLabel(i.endMonth)}`}
                          {i.thirteenth && (i.thirteenthMode === "SPLIT" ? " · 13º nas contas de dez e jan" : " · 13º nas contas de jan")}
                          {i.excludeFromSplit && " · fora da divisão"}
                        </span>
                      </span>
                      <span className="money" style={{ textAlign: "right" }}>
                        {brl(i.amount)}
                        {bonus > 0 && <small className="label" style={{ display: "block" }}>+ {brl(bonus)} de 13º</small>}
                      </span>
                      {canTerminate && (
                        <button className="btn sm ghost" title="Encerrar o salário e lançar a rescisão" onClick={() => openForm({ type: "termination", income: i })}>
                          Demissão
                        </button>
                      )}
                      {canEdit && (
                        <button className="icon-btn" aria-label="Editar renda" onClick={() => openForm({ type: "income", initial: i })}>
                          <Icon name="pencil" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="panel" style={{ padding: 20 }}>
            <div className="card-title">Seu dia a dia</div>
            <p className="label" style={{ margin: "4px 0 12px" }}>
              Quanto você reserva por mês para gastos do dia a dia (transporte, lanches, lazer). Entra no saldo previsto.
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <div style={{ flex: 1 }}>
                <MoneyInput value={daily} onChange={setDaily} />
              </div>
              <button className="btn primary" style={{ height: 38 }} onClick={() => mutate("PATCH", `/api/members/${viewerId}`, { dailyBudget: daily }, "Dia a dia salvo")}>
                Salvar
              </button>
            </div>
          </section>

          {mine && (
            <section className="panel" style={{ padding: 20 }}>
              <div className="card-title">Início do acompanhamento</div>
              <p className="label" style={{ margin: "4px 0 12px" }}>
                Mês da primeira fatura com seus gastos registrados. Antes dele o app só conhece sua renda, então esses meses ficam
                fora da sobra acumulada e do fluxo de caixa.
              </p>
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <MonthSelect value={since} onChange={setSince} />
                </div>
                <button
                  className="btn primary"
                  style={{ height: 38 }}
                  onClick={() =>
                    mutate("PATCH", `/api/members/${viewerId}`, { trackingStart: since === mine.trackingAuto ? null : since }, "Início do acompanhamento salvo")
                  }
                >
                  Salvar
                </button>
              </div>
              <p className="label" style={{ marginTop: 8 }}>
                {mine.trackingStart == null
                  ? `Automático: ${monthLabel(mine.trackingAuto).toLowerCase()}, pela primeira fatura importada ou pela sua entrada no grupo.`
                  : `Escolhido por você. O automático seria ${monthLabel(mine.trackingAuto).toLowerCase()}.`}
                {mine.trackingStart != null && (
                  <>
                    {" "}
                    <button
                      style={{ padding: 0, border: 0, background: "none", color: "var(--blue)", cursor: "pointer", font: "inherit" }}
                      onClick={async () => {
                        if (await mutate("PATCH", `/api/members/${viewerId}`, { trackingStart: null }, "Voltou ao automático")) setSince(mine.trackingAuto);
                      }}
                    >
                      Usar o automático
                    </button>
                  </>
                )}
              </p>
            </section>
          )}

          <section className="panel" style={{ padding: 20 }}>
            <div className="card-title">Como dividir as contas da casa</div>
            {people.length < 2 && <p className="label" style={{ marginTop: 4 }}>Convide alguém para o grupo para dividir as contas.</p>}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
              {MODES.map((mo) => (
                <label
                  key={mo.k}
                  className="switch"
                  style={{ padding: 10, border: "1px solid var(--border-2)", borderRadius: 10, borderColor: splitMode === mo.k ? "var(--blue)" : undefined, opacity: isOwner ? 1 : 0.7 }}
                >
                  <input
                    type="radio"
                    name="split"
                    style={{ appearance: "auto", width: 16, height: 16, background: "none" }}
                    checked={splitMode === mo.k}
                    disabled={!isOwner}
                    onChange={() => mutate("PATCH", "/api/groups/current", { splitMode: mo.k }, "Divisão atualizada")}
                  />
                  <span>
                    <b>{mo.t}</b>
                    <small>{mo.d}</small>
                  </span>
                </label>
              ))}
            </div>
            {!isOwner && <p className="label" style={{ marginTop: 8 }}>Só o dono do grupo pode alterar a forma de divisão.</p>}

            {splitMode === "CUSTOM" && isOwner && (
              <div style={{ marginTop: 14 }}>
                {summary.map((s) => (
                  <div className="row" key={s.userId}>
                    <span className="t">{person(s.userId)?.name}</span>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      max={100}
                      style={{ width: 90 }}
                      value={custom[s.userId] ?? 0}
                      onChange={(e) => setCustom({ ...custom, [s.userId]: Number(e.target.value) })}
                    />
                    <span>%</span>
                  </div>
                ))}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                  <span className="label" style={{ color: customSum === 100 ? undefined : "var(--red)" }}>Total: {customSum}%</span>
                  <button className="btn primary" disabled={customSum !== 100} onClick={saveCustom}>
                    Salvar percentuais
                  </button>
                </div>
              </div>
            )}

            <div className="list-title">Divisão em {monthShortLabel(month)}</div>
            {summary.map((s) => (
              <div className="row" key={s.userId}>
                <span className="dot" style={{ background: person(s.userId)?.color }} />
                <span className="t">{person(s.userId)?.name}</span>
                <b>{pct(s.share, 1)}</b>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
