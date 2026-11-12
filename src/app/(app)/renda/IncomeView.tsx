"use client";

import { useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { MonthSelect, type IncomeData } from "@/components/Forms";
import { Icon } from "@/components/Icons";
import { Amount, Avatar, MoneyInput } from "@/components/ui";
import { incomeIn, thirteenthIn } from "@/lib/finance";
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

const JOB_WORDS = /sal[aá]rio|emprego|clt|holerite/i;
const recurring = (i: IncomeData) => i.endMonth == null || i.endMonth > i.startMonth;
const monthsOf = (i: IncomeData) => (i.endMonth ?? i.startMonth) - i.startMonth + 1;

function periodLabel(i: IncomeData) {
  if (i.endMonth == null) return `Desde ${monthShortLabel(i.startMonth)}`;
  if (i.endMonth === i.startMonth) return `Só em ${monthShortLabel(i.startMonth)}`;
  return `${monthShortLabel(i.startMonth)} a ${monthShortLabel(i.endMonth)}`;
}

/** Selo de quando a renda entra, olhando para o mês aberto na tela. */
function statusPill(i: IncomeData, month: number): { t: string; c: "blue" | "gray" } {
  if (i.startMonth > month) return { t: `Começa em ${monthShortLabel(i.startMonth)}`, c: "gray" };
  if (i.endMonth != null && i.endMonth < month) return { t: "Encerrada", c: "gray" };
  if (i.endMonth == null) return { t: "Todo mês", c: "blue" };
  if (i.endMonth === i.startMonth) return { t: "Só este mês", c: "gray" };
  return { t: `Até ${monthShortLabel(i.endMonth)}`, c: "gray" };
}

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
  const solo = people.length < 2;
  const [daily, setDaily] = useState(mine?.dailyBudget ?? 0);
  const [since, setSince] = useState(mine ? (mine.trackingStart ?? mine.trackingAuto) : month);
  const [custom, setCustom] = useState<Record<string, number>>(
    Object.fromEntries(summary.map((s) => [s.userId, s.sharePercent || Math.round(100 / summary.length)])),
  );
  const customSum = Object.values(custom).reduce((a, b) => a + b, 0);

  async function saveCustom() {
    for (const s of summary) await mutate("PATCH", `/api/members/${s.userId}`, { sharePercent: custom[s.userId] ?? 0 });
  }

  const total = summary.reduce((a, s) => a + s.income, 0);
  const termIds = new Set(terminations.map((t) => t.id));
  const isRescission = (i: IncomeData) => !!i.terminationId && termIds.has(i.terminationId);
  const activeCount = incomes.filter((i) => incomeIn(i, month) > 0).length;
  const canEditOf = (userId: string) => isOwner || userId === viewerId;
  // você primeiro, depois as outras pessoas
  const ordered = [...summary].sort((a, b) => Number(b.userId === viewerId) - Number(a.userId === viewerId));

  // composição da renda do mês: por fonte quando é só você, por pessoa quando há mais gente
  const parts = solo
    ? incomes
        .map((i) => ({ key: i.id, label: i.description, value: incomeIn(i, month) }))
        .filter((x) => x.value > 0)
        .sort((a, b) => b.value - a.value)
        .map((x, idx) => ({ ...x, color: `color-mix(in srgb, var(--blue) ${Math.max(25, 100 - idx * 28)}%, var(--panel-3))` }))
    : ordered.map((s) => ({ key: s.userId, label: person(s.userId)?.name ?? "", value: s.income, color: person(s.userId)?.color ?? "var(--blue)" }));

  function rescissionBlock(t: TerminationRow) {
    const items = incomes.filter((i) => i.terminationId === t.id).sort((a, b) => a.startMonth - b.startMonth);
    const sum = items.reduce((a, i) => a + i.amount * monthsOf(i), 0);
    const canEdit = canEditOf(t.userId);
    return (
      <>
        <div className="inc-term">
          <div className="inc-term-text">
            <b>Demissão registrada · {TERMINATION_LABEL[t.kind]}</b>
            <span>
              Último dia de trabalho em {brDate(t.date)}.{canEdit && " Desfazer devolve o salário e apaga a rescisão."}
            </span>
          </div>
          {canEdit && (
            <button
              className="btn inc-term-btn"
              onClick={() =>
                confirm("Desfazer a demissão? O salário volta a contar e as entradas da rescisão são apagadas.") &&
                mutate("DELETE", `/api/terminations/${t.id}`, undefined, "Demissão desfeita")
              }
            >
              <Icon name="undo" /> Desfazer demissão
            </button>
          )}
        </div>
        {items.length > 0 && (
          <div className="inc-resc">
            <div className="inc-resc-head">
              <b>Rescisão a receber</b>
              <span className="label">Estimativa bruta, confira pelo termo de rescisão</span>
            </div>
            {items.map((i) => {
              const n = monthsOf(i);
              const on = isActive(month, i.startMonth, i.endMonth);
              return (
                <div className={`inc-resc-row${on ? " on" : ""}`} key={i.id}>
                  <span className="t">{i.description}</span>
                  <span className="m">{n > 1 ? `${monthShortLabel(i.startMonth)} a ${monthShortLabel(i.endMonth ?? i.startMonth)}` : monthShortLabel(i.startMonth)}</span>
                  <span className="money">{n > 1 ? `${n} × ${brl(i.amount)}` : brl(i.amount)}</span>
                  {canEdit && (
                    <button className="icon-btn" aria-label={`Editar ${i.description}`} onClick={() => openForm({ type: "income", initial: i })}>
                      <Icon name="pencil" />
                    </button>
                  )}
                </div>
              );
            })}
            <div className="inc-resc-total">
              <b>Total previsto</b>
              <b className="money">{brl(sum)}</b>
            </div>
          </div>
        )}
      </>
    );
  }

  function incomeCard(i: IncomeData) {
    const active = isActive(month, i.startMonth, i.endMonth);
    const canEdit = canEditOf(i.userId);
    const bonus = thirteenthIn(i, month);
    const term = terminations.find((t) => t.incomeId === i.id);
    const canTerminate = canEdit && !term && i.endMonth == null;
    // o convite em destaque só aparece em renda com cara de emprego; nas outras fica um botão discreto
    const job = canTerminate && (!!i.thirteenth || JOB_WORDS.test(i.description));
    const pill = statusPill(i, month);
    const who = i.userId === viewerId ? null : person(i.userId)?.name.split(" ")[0];
    return (
      <article className={`inc-card${active ? "" : " off"}`} key={i.id}>
        <div className="inc-main">
          <span className={`inc-ic${recurring(i) ? "" : " gray"}`}>
            <Icon name={recurring(i) ? "briefcase" : "sparkle"} />
          </span>
          <div className="inc-info">
            <div className="inc-title">
              <h3>{i.description}</h3>
              <span className={`pill ${pill.c}`}>{pill.t}</span>
            </div>
            <div className="label">
              {periodLabel(i)}
              {i.thirteenth && (i.thirteenthMode === "SPLIT" ? " · 13º nas contas de dez e jan" : " · 13º nas contas de jan")}
              {i.excludeFromSplit && !solo && " · fora da divisão"}
            </div>
          </div>
          <div className="inc-amount">
            <span className="money">{brl(i.amount)}</span>
            <span className="label">{bonus > 0 ? `+ ${brl(bonus)} de 13º` : recurring(i) ? "por mês" : "uma vez"}</span>
          </div>
          {canEdit && (
            <button className="btn inc-edit" onClick={() => openForm({ type: "income", initial: i })} aria-label={`Editar ${i.description}`}>
              <Icon name="pencil" />
              <span>Editar</span>
            </button>
          )}
          {canTerminate && !job && (
            <button className="btn ghost inc-edit" onClick={() => openForm({ type: "termination", income: i })} title="Encerrar esta renda e lançar a rescisão" aria-label="Registrar demissão">
              <Icon name="exit" />
              <span>Demissão</span>
            </button>
          )}
        </div>
        {job && (
          <div className="inc-foot">
            <p>
              <b>{who ? `${who} saiu deste emprego?` : "Saiu deste emprego?"}</b> Encerre o salário e lance a rescisão que ainda vai entrar.
            </p>
            <button className="btn" onClick={() => openForm({ type: "termination", income: i })}>
              <Icon name="exit" /> Registrar demissão
            </button>
          </div>
        )}
        {term && rescissionBlock(term)}
      </article>
    );
  }

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Nossa renda</h1>
          <p>
            {solo ? "Seu salário e outras entradas" : "Salários e outras entradas de cada pessoa"} em {monthLabel(month).toLowerCase()}.
          </p>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => openForm({ type: "income" })}>
            <Icon name="plus" /> Nova renda
          </button>
        </div>
      </section>

      <div className="inc-layout">
        <section className="panel inc-panel">
          <div className="inc-total">
            <div>
              <div className="card-title">Entra em {monthLabel(month).toLowerCase()}</div>
              <Amount cents={total} size="lg" />
            </div>
            <span className={`pill ${activeCount > 0 ? "green" : "gray"}`}>
              {activeCount === 0 ? "Nenhuma entrada neste mês" : activeCount === 1 ? "1 entrada ativa" : `${activeCount} entradas ativas`}
            </span>
          </div>

          {total > 0 && parts.length > 1 && (
            <div>
              <div className="inc-bar" role="img" aria-label={parts.map((x) => `${x.label} ${pct((x.value / total) * 100, 1)}`).join(", ")}>
                {parts.map((x) => (
                  <div key={x.key} style={{ flexGrow: x.value, background: x.color }} />
                ))}
              </div>
              <div className="inc-legend">
                {parts.map((x) => (
                  <span key={x.key}>
                    <i style={{ background: x.color }} />
                    {x.label} <b>{pct((x.value / total) * 100, 1)}</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          {ordered.map((s) => {
            const p = person(s.userId);
            const list = incomes
              .filter((i) => i.userId === s.userId && !isRescission(i))
              .sort((a, b) => Number(isActive(month, b.startMonth, b.endMonth)) - Number(isActive(month, a.startMonth, a.endMonth)));
            // demissão cuja renda original não está mais na lista: mostra a rescisão sozinha
            const orphan = terminations.filter((t) => t.userId === s.userId && !list.some((i) => i.id === t.incomeId));
            return (
              <div className="inc-group" key={s.userId}>
                {!solo && (
                  <div className="inc-person">
                    {p && <Avatar name={p.name} color={p.color} size="lg" />}
                    <h2>
                      {p?.name}
                      {s.userId === viewerId && <span> (você)</span>}
                    </h2>
                    <b className="money">{brl(s.income)}</b>
                  </div>
                )}
                {list.length === 0 && orphan.length === 0 && <div className="label inc-empty">Nenhuma renda cadastrada.</div>}
                {list.map(incomeCard)}
                {orphan.map((t) => (
                  <article className="inc-card" key={t.id}>
                    {rescissionBlock(t)}
                  </article>
                ))}
                {canEditOf(s.userId) && (
                  <button className="inc-add" onClick={() => openForm({ type: "income", initial: { userId: s.userId } })}>
                    <span className="inc-ic gray">
                      <Icon name="plus" />
                    </span>
                    <span>
                      <b>{list.length === 0 ? "Cadastrar renda" : "Adicionar outra entrada"}</b>
                      <small>Salário, freela, aluguel, bônus, reembolso</small>
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </section>

        <div className="inc-side">
          {solo ? (
            <section className="panel inc-solo-split">
              <span className="tile-ic">
                <Icon name="users" />
              </span>
              <div>
                <div className="card-title">Divisão das contas</div>
                <p className="label">Só você neste grupo. A divisão aparece quando alguém entrar.</p>
              </div>
              <Link className="btn" href="/casa#convidar">
                Convidar
              </Link>
            </section>
          ) : (
            <section className="panel inc-side-card">
              <div className="card-title">Como dividir as contas da casa</div>
              <div className="inc-modes">
                {MODES.map((mo) => (
                  <label key={mo.k} className={`slot-opt${splitMode === mo.k ? " on" : ""}`} style={{ opacity: isOwner ? 1 : 0.7 }}>
                    <input
                      type="radio"
                      name="split"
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
                        aria-label={`Percentual de ${person(s.userId)?.name}`}
                        value={custom[s.userId] ?? 0}
                        onChange={(e) => setCustom({ ...custom, [s.userId]: Number(e.target.value) })}
                      />
                      <span>%</span>
                    </div>
                  ))}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
                    <span className="label" style={{ color: customSum === 100 ? undefined : "var(--red)" }}>
                      Total: {customSum}%
                    </span>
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
          )}

          <section className="panel inc-side-card">
            <div className="card-title">Seu dia a dia</div>
            <p className="label inc-help">Quanto você reserva por mês para transporte, lanches e lazer. Entra no saldo previsto.</p>
            <div className="inc-field">
              <div style={{ flex: 1, minWidth: 0 }}>
                <MoneyInput value={daily} onChange={setDaily} />
              </div>
              <button className="btn primary" onClick={() => mutate("PATCH", `/api/members/${viewerId}`, { dailyBudget: daily }, "Dia a dia salvo")}>
                Salvar
              </button>
            </div>
            {mine && mine.income > 0 && (
              <div className="inc-rest">
                <span className="label">Sobra da sua renda depois do dia a dia</span>
                <b className="money" style={{ color: mine.income - daily < 0 ? "var(--red)" : undefined }}>
                  {brl(mine.income - daily)}
                </b>
              </div>
            )}
          </section>

          {mine && (
            <section className="panel inc-side-card">
              <div className="card-title">Início do acompanhamento</div>
              <p className="label inc-help">Mês da primeira fatura com seus gastos. Os meses anteriores ficam fora da sobra acumulada e do fluxo de caixa.</p>
              <div className="inc-field">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <MonthSelect value={since} onChange={setSince} />
                </div>
                <button
                  className="btn primary"
                  onClick={() =>
                    mutate("PATCH", `/api/members/${viewerId}`, { trackingStart: since === mine.trackingAuto ? null : since }, "Início do acompanhamento salvo")
                  }
                >
                  Salvar
                </button>
              </div>
              <p className="label" style={{ marginTop: 10 }}>
                {mine.trackingStart == null ? (
                  <>
                    <span className="pill gray" style={{ marginRight: 6 }}>
                      Automático
                    </span>
                    {monthLabel(mine.trackingAuto)}, pela primeira fatura importada ou pela sua entrada no grupo.
                  </>
                ) : (
                  <>
                    <span className="pill blue" style={{ marginRight: 6 }}>
                      Escolhido por você
                    </span>
                    O automático seria {monthLabel(mine.trackingAuto).toLowerCase()}.{" "}
                    <button
                      className="link-btn"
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
        </div>
      </div>
    </>
  );
}
