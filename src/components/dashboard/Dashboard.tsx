"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import type { Dashboard as D } from "@/lib/finance";
import type { Insights } from "@/lib/insights";
import type { PlanGlance } from "@/lib/plan-data";
import { MONTHS, monthKey, monthLabel, monthShortLabel } from "@/lib/month";
import { brl, pct } from "@/lib/money";
import { DASH_WIDGETS, DEFAULT_DASH_CARDS, WIDGET_INFO, planOf, reservePlanSlot, widgetOf } from "@/lib/widgets";
import { PURCHASE_CATEGORY_COLOR, PURCHASE_CATEGORY_ICON, PURCHASE_CATEGORY_LABEL } from "@/lib/categories";
import { useApp } from "../AppProvider";
import { CreditCard } from "../CreditCard";
import { Icon } from "../Icons";
import { Amount, Avatar, CheckCircle, Modal } from "../ui";
import { CalendarArt, CardArt, HelmetArt, HouseArt, LeatherWalletArt, ScalesArt, WalletArt } from "../Illustrations";

type PlanOpt = { id: string; name: string; targetMonth: number };

export function Dashboard({ d, raw, extra, plans }: { d: D; raw: string[]; extra: Partial<Insights>; plans: PlanOpt[] }) {
  const empty = d.saldo.salary === 0 && d.contas.items.length === 0 && d.divisao.total === 0;
  const [editing, setEditing] = useState<number | null>(null);
  const slot = (i: number) => <Slot value={raw[i]} d={d} extra={extra} onCustomize={() => setEditing(i)} />;
  return (
    <>
      {empty && <Onboarding />}
      <div className="dash">
        <Saldo d={d} />
        <div className="dash-fit">
          <ContasAPagar d={d} />
        </div>
        <div className="dash-fit">{slot(0)}</div>
        <Cartoes d={d} />
        <div className="dash-fit">{slot(1)}</div>
        <div className="span-3 dash-tools">
          <button className="btn ghost sm" onClick={() => setEditing(0)}>
            <Icon name="settings" /> Personalizar visão geral
          </button>
        </div>
        {d.highlights.length > 0 && (
          <div className="span-3 highlights">
            {d.highlights.map((h) => (
              <Highlight key={h.id} h={h} />
            ))}
          </div>
        )}
      </div>
      {editing != null && <CustomizeCards slots={raw} plans={plans} focus={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

// ------------------------------------------------------------------ Cards personalizáveis

type Tools = { onCustomize: () => void };

function Slot({ value, d, extra, onCustomize }: { value: string; d: D; extra: Partial<Insights> } & Tools) {
  switch (widgetOf(value)) {
    case "divisao":
      return <Divisao d={d} onCustomize={onCustomize} />;
    case "moradia":
      return <Moradia d={d} onCustomize={onCustomize} />;
    case "categorias":
      return extra.categorias ? <Categorias v={extra.categorias} onCustomize={onCustomize} /> : null;
    case "proximos":
      return extra.proximos ? <Proximos v={extra.proximos} onCustomize={onCustomize} /> : null;
    case "assinaturas":
      return extra.assinaturas ? <Assinaturas v={extra.assinaturas} onCustomize={onCustomize} /> : null;
    case "reserva": {
      // planejamento escolhido; se ele não existe mais, fica a reserva geral
      const plan = extra.planos?.[planOf(value) ?? ""];
      if (plan) return <ReservaPlano p={plan} onCustomize={onCustomize} />;
      return extra.reserva ? <Reserva v={extra.reserva} onCustomize={onCustomize} /> : null;
    }
    default:
      return null;
  }
}

function CardTitle({ title, sub, onCustomize }: { title: string; sub?: ReactNode } & Tools) {
  return (
    <div className="card-title">
      {title}
      {sub}
      <button className="slot-btn" onClick={onCustomize} aria-label={`Trocar o card ${title}`} title="Trocar este card">
        <Icon name="settings" />
      </button>
    </div>
  );
}

function CustomizeCards({ slots, plans, focus, onClose }: { slots: string[]; plans: PlanOpt[]; focus: number; onClose: () => void }) {
  const { viewerId, mutate } = useApp();
  // plano que não existe mais volta para a reserva geral
  const [v, setV] = useState<string[]>(() => slots.map((x) => (planOf(x) && !plans.some((p) => p.id === planOf(x)) ? "reserva" : x)));
  const [busy, setBusy] = useState(false);
  const names = ["Espaço 1 · ao lado de Contas a pagar", "Espaço 2 · ao lado de Cartões"];
  // o que o card Reserva pode mostrar: a reserva geral e cada planejamento
  const reserveOpts = [
    { value: "reserva", label: "Reserva geral", hint: "Tudo o que foi guardado e a meta do grupo." },
    ...plans.map((p) => ({ value: reservePlanSlot(p.id), label: p.name, hint: `Planejamento · ${monthLabel(p.targetMonth)}` })),
  ];
  const set = (i: number, x: string) => setV((cur) => cur.map((y, k) => (k === i ? x : y)));

  async function save() {
    setBusy(true);
    const ok = await mutate("PATCH", `/api/members/${viewerId}`, { dashboardCards: v }, "Visão geral atualizada");
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal
      title="Personalizar visão geral"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={() => setV([...DEFAULT_DASH_CARDS])} style={{ marginRight: "auto" }}>
            Restaurar padrão
          </button>
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={busy} onClick={save}>
            Salvar
          </button>
        </>
      }
    >
      <div className="modal-body">
        <p className="label">Escolha o que aparece nos dois espaços. A escolha vale só para você.</p>
        {[0, 1].map((i) => {
          const cur = widgetOf(v[i]);
          const other = v[1 - i];
          // a Reserva só fica indisponível quando não sobra nenhuma opção dela para este espaço
          const freeReserve = reserveOpts.filter((o) => o.value !== other);
          return (
            <fieldset key={i} className="slot-pick">
              <legend>{names[i]}</legend>
              {DASH_WIDGETS.map((w) => {
                const taken = w === "reserva" ? freeReserve.length === 0 : w !== "oculto" && widgetOf(other) === w;
                const on = cur === w;
                return (
                  <div key={w} className="slot-opt-wrap">
                    <label className={`slot-opt ${on ? "on" : ""} ${taken ? "taken" : ""}`}>
                      <input
                        type="radio"
                        name={`slot-${i}`}
                        checked={on}
                        disabled={taken}
                        autoFocus={i === focus && on}
                        onChange={() => set(i, w === "reserva" ? freeReserve[0].value : w)}
                      />
                      <span>
                        <b>{WIDGET_INFO[w].label}</b>
                        <small>{taken ? "Já está no outro espaço" : WIDGET_INFO[w].hint}</small>
                      </span>
                    </label>
                    {w === "reserva" && on && (
                      <div className="slot-sub" role="radiogroup" aria-label="O que o card Reserva mostra">
                        <span className="slot-sub-title">Mostrar no card</span>
                        {reserveOpts.map((o) => {
                          const busyElsewhere = o.value === other;
                          return (
                            <label key={o.value} className={`slot-opt sub ${v[i] === o.value ? "on" : ""} ${busyElsewhere ? "taken" : ""}`}>
                              <input type="radio" name={`slot-${i}-reserva`} checked={v[i] === o.value} disabled={busyElsewhere} onChange={() => set(i, o.value)} />
                              <span>
                                <b>{o.label}</b>
                                <small>{busyElsewhere ? "Já está no outro espaço" : o.hint}</small>
                              </span>
                            </label>
                          );
                        })}
                        {plans.length === 0 && (
                          <small className="slot-sub-empty">
                            Crie um <Link href="/planejamento/novo">planejamento</Link> para acompanhar aqui quanto falta para ele.
                          </small>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </fieldset>
          );
        })}
      </div>
    </Modal>
  );
}

function Onboarding() {
  const { openForm } = useApp();
  return (
    <section className="panel onboard">
      <div>
        <h3>Bem-vindo ao Nosso Caixa 👋</h3>
        <p>Cadastre sua renda, as contas do mês e seus cartões para ver o saldo previsto.</p>
      </div>
      <div className="actions">
        <button className="btn" onClick={() => openForm({ type: "income" })}>
          Adicionar renda
        </button>
        <button className="btn" onClick={() => openForm({ type: "card" })}>
          Adicionar cartão
        </button>
        <button className="btn primary" onClick={() => openForm({ type: "bill" })}>
          Adicionar conta
        </button>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Saldo previsto

function Saldo({ d }: { d: D }) {
  const { people, toast } = useApp();
  const s = d.saldo;
  const spent = s.casa + s.pessoais + s.dia;
  const base = Math.max(s.salary, spent, 1);
  const segs = [
    { v: s.casa, c: "var(--navy)" },
    { v: s.pessoais, c: "var(--blue)" },
    { v: s.dia, c: "var(--border-2)" },
    { v: Math.max(0, s.sobra), c: "var(--green)" },
  ];
  const neg = s.sobra < 0;
  const p = (n: number) => pct(Math.round(n));
  return (
    <section className="panel card span-2">
      <div className="card-title">
        Saldo previsto
        <button
          className="info-dot m-only"
          onClick={() => toast("Valor estimado após pagar todas as contas do mês: salário menos sua parte da casa, contas pessoais e dia a dia.")}
          aria-label="O que é o saldo previsto"
        >
          i
        </button>
      </div>
      <div className="illus desk-only" style={{ top: 4, right: 30 }}>
        <WalletArt size={124} />
      </div>
      <div className="illus m-only saldo-wallet">
        <LeatherWalletArt size={104} />
      </div>
      <div className="saldo-head">
        <Amount cents={s.sobra} size="xl" />
        <div className="divider" />
        <div>
          <div className={`trend ${neg ? "neg" : ""}`}>
            <Icon name={neg ? "trendDown" : "trend"} />
            {!s.tracked
              ? "Sem despesas registradas neste mês"
              : s.salary === 0
              ? "Cadastre sua renda"
              : neg
                ? `${brl(-s.sobra)} acima do salário`
                : `${p(s.pct.sobra)} do salário livre`}
          </div>
          <div className="label m-hide" style={{ marginTop: 3 }}>
            {s.tracked || s.since == null ? (
              "valor estimado após pagar todas as contas"
            ) : (
              <>
                o acompanhamento começa em {monthLabel(s.since).toLowerCase()} · <Link href="/renda">ajustar</Link>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="seg-bar" style={{ background: spent === 0 && s.salary === 0 ? "var(--panel-3)" : undefined, borderRadius: 4 }}>
        {segs.map((g, i) =>
          g.v > 0 ? <div key={i} style={{ flex: `${g.v / base} 1 0`, background: g.c }} /> : null,
        )}
      </div>
      <div className="legend">
        <div className="legend-salary">
          <div className="label">Salário</div>
          <div className="val">
            {brl(s.salary)}
            <Link href="/renda" aria-label="Editar renda">
              <Icon name="pencil" />
            </Link>
          </div>
        </div>
        <div>
          <div className="label">
            <span className="dot" style={{ background: "var(--navy)" }} />
            {people.length === 2 ? "Sua metade da casa" : "Sua parte da casa"}
          </div>
          <div className="val">
            <span className="m-hide">− </span>
            {brl(s.casa)} <small><span className="m-hide">· </span>{p(s.pct.casa)}</small>
          </div>
        </div>
        <div>
          <div className="label">
            <span className="dot" style={{ background: "var(--blue)" }} />
            Contas pessoais
          </div>
          <div className="val">
            <span className="m-hide">− </span>
            {brl(s.pessoais)} <small><span className="m-hide">· </span>{p(s.pct.pessoais)}</small>
          </div>
        </div>
        <div>
          <div className="label">
            <span className="dot" style={{ background: "var(--border-2)" }} />
            Dia a dia
          </div>
          <div className="val">
            <span className="m-hide">− </span>
            {brl(s.dia)} <small><span className="m-hide">· </span>{p(s.pct.dia)}</small>
          </div>
        </div>
        <div>
          <div className="label" style={{ color: "var(--text)", fontWeight: 600 }}>
            <span className="dot" style={{ background: "var(--green)" }} />
            <span className="m-hide">= </span>Sobra
          </div>
          <div className="val" style={{ color: neg ? "var(--red)" : "var(--green)" }}>
            {brl(s.sobra)} <small><span className="m-hide">· </span>{p(s.pct.sobra)}</small>
          </div>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Contas a pagar

function ContasAPagar({ d }: { d: D }) {
  const { mutate } = useApp();
  const c = d.contas;
  const [filter, setFilter] = useState<number | null>(null);
  const days = [...new Set(c.items.map((i) => i.dueDay))].sort((a, b) => a - b);
  const list = filter == null ? c.items : c.items.filter((i) => i.dueDay === filter);
  const highlighted = filter ?? c.nextDueDay;
  const when =
    c.daysUntil == null
      ? c.items.length
        ? "tudo pago ✓"
        : "nenhuma conta"
      : c.daysUntil === 0
        ? "vence hoje"
        : c.daysUntil < 0
          ? `atrasada há ${-c.daysUntil} dia${c.daysUntil === -1 ? "" : "s"}`
          : `em ${c.daysUntil} dia${c.daysUntil === 1 ? "" : "s"}`;

  return (
    <section className="panel card">
      <div className="card-title">
        Contas a pagar
        {c.nextDueDay != null && <span className="sub">• dia {String(c.nextDueDay).padStart(2, "0")}</span>}
      </div>
      <div className="illus" style={{ top: 10 }}>
        <CalendarArt size={84} />
      </div>
      <div style={{ marginTop: 14 }}>
        <Amount cents={c.total} size="md" />
      </div>
      <div className="label" style={{ marginTop: 6 }}>
        {when} · <b style={{ color: "var(--text-2)" }}>{c.paidCount} de {c.items.length} pagas</b>
      </div>
      {days.length > 0 && (
        <div className="chips">
          {days.map((day) => {
            const its = c.items.filter((i) => i.dueDay === day);
            const allPaid = its.every((i) => i.paid);
            return (
              <button
                key={day}
                className={`chip ${highlighted === day ? "on" : ""} ${allPaid ? "done" : ""}`}
                onClick={() => setFilter((f) => (f === day ? null : day))}
                aria-pressed={filter === day}
              >
                {String(day).padStart(2, "0")}
                <span className="dots">
                  {its.slice(0, 5).map((i) => (
                    <i key={i.key} />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className="bill-list">
        {list.length === 0 && <div className="empty">Nenhuma conta neste mês.</div>}
        {list.map((i) => (
          <div key={i.key} className={`bill-row ${i.paid ? "paid" : ""}`}>
            <CheckCircle
              on={i.paid}
              label={i.paid ? `Desmarcar ${i.title}` : `Marcar ${i.title} como paga`}
              onClick={() => mutate("POST", "/api/payments", { kind: i.kind, refId: i.refId, month: d.month, paid: !i.paid })}
            />
            <span className="t">
              {i.title}
              {filter == null && <span className="d"> · dia {String(i.dueDay).padStart(2, "0")}</span>}
            </span>
            <span className="money">
              {i.estimated ? "≈ " : ""}
              {brl(i.amount)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Divisão da casa

function Divisao({ d, onCustomize }: { d: D } & Tools) {
  const { people, viewerId, person, mutate } = useApp();
  const v = d.divisao;
  const ordered = [...v.perMember].sort((a, b) => (a.userId === viewerId ? -1 : b.userId === viewerId ? 1 : 0));
  const alone = people.length < 2;
  const tr = [...v.transfers].sort((a, b) => Number(b.fromId === viewerId || b.toId === viewerId) - Number(a.fromId === viewerId || a.toId === viewerId));
  const first = tr[0];
  const first2 = (id: string) => person(id)?.name.split(" ")[0] ?? "Alguém";

  function transferText(t: (typeof tr)[number]) {
    if (t.toId === viewerId) return <>{first2(t.fromId)} te devolve <b>{brl(t.amount)}</b> no Pix</>;
    if (t.fromId === viewerId) return <>Você devolve <b>{brl(t.amount)}</b> para {first2(t.toId)} no Pix</>;
    return <>{first2(t.fromId)} devolve <b>{brl(t.amount)}</b> para {first2(t.toId)}</>;
  }

  return (
    <section className="panel card" style={{ display: "flex", flexDirection: "column" }}>
      <CardTitle title="Divisão da casa" onCustomize={onCustomize} />
      <div className="illus" style={{ top: 18, right: 26 }}>
        <ScalesArt size={88} />
      </div>
      <div className="label" style={{ marginTop: 26 }}>
        Total das contas
      </div>
      <div style={{ marginTop: 2 }}>
        <Amount cents={v.total} size="md" />
      </div>

      {alone ? (
        <div className="empty" style={{ flex: 1 }}>
          Convide alguém para dividir as contas da casa.
          <Link className="btn primary" href="/casa#convidar">
            Convidar pessoa
          </Link>
          <button className="btn ghost sm" onClick={onCustomize}>
            Não divido a casa — trocar este card
          </button>
        </div>
      ) : (
        <>
          <div className="split-legend">
            {ordered.map((m, i) => {
              const p = person(m.userId);
              const right = ordered.length === 2 && i === 1;
              return (
                <div key={m.userId} style={{ textAlign: right ? "right" : "left" }}>
                  <div className="label" style={{ justifyContent: right ? "flex-end" : undefined }}>
                    {!right && <span className="dot" style={{ background: p?.color }} />}
                    {m.userId === viewerId ? "Você paga" : `${p?.name.split(" ")[0]} paga`}
                    {right && <span className="dot" style={{ background: p?.color }} />}
                  </div>
                  <span className="money">{brl(m.paid)}</span>
                </div>
              );
            })}
          </div>
          <div className="split-wrap">
            <div className="split-bar">
              {ordered.map((m) => (
                <div key={m.userId} style={{ width: `${m.paidPct}%`, background: person(m.userId)?.color }}>
                  {m.paidPct >= 12 ? pct(m.paidPct, 1) : ""}
                </div>
              ))}
            </div>
            {ordered.length === 2 && v.total > 0 && (
              <div className="split-marker" style={{ left: `calc(${ordered[0].paidPct}% - 1px)` }} />
            )}
          </div>
        </>
      )}

      <div className="card-scroll">
      <div className="list-title">Quem paga cada conta</div>
      <div>
        {v.items.length === 0 && <div className="empty">Nenhuma conta da casa neste mês.</div>}
        {v.items.map((i) => (
          <div className="row" key={i.key}>
            <span className="dot" style={{ background: person(i.payerId)?.color }} title={person(i.payerId)?.name} />
            <span className="t">{i.title}</span>
            <span className="money">{brl(i.amount)}</span>
          </div>
        ))}
      </div>
      </div>

      {first && (
        <div className="card-foot">
          <Avatar name={person(first.fromId)?.name ?? "?"} color={person(first.fromId)?.color ?? "#999"} />
          <span className="arrow">→</span>
          <Avatar name={person(first.toId)?.name ?? "?"} color={person(first.toId)?.color ?? "#999"} />
          <span className="t" style={{ textDecoration: first.done ? "line-through" : undefined, color: first.done ? "var(--faint)" : undefined }}>
            {transferText(first)}
            {tr.length > 1 && <span className="faint"> · +{tr.length - 1}</span>}
          </span>
          <button
            className="btn"
            onClick={() =>
              mutate(
                "POST",
                "/api/settlements",
                { month: d.month, fromId: first.fromId, toId: first.toId, amount: first.amount, done: !first.done },
                first.done ? "Acerto desfeito" : "Acerto marcado como feito",
              )
            }
          >
            {first.done ? (
              <>
                <Icon name="check" /> Feito
              </>
            ) : (
              "Marcar feito"
            )}
          </button>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Cartões

function Cartoes({ d }: { d: D }) {
  const { openForm } = useApp();
  const [idx, setIdx] = useState(0);
  const cards = d.cartoes;
  const i = Math.min(idx, Math.max(0, cards.length - 1));
  const cur = cards[i];
  const swipe = useSwipe(i, cards.length, setIdx);

  return (
    <section className="panel card">
      <div className="card-title">Cartões</div>
      <div className="illus" style={{ top: 22, right: 30 }}>
        <CardArt size={90} />
      </div>
      <div className="label" style={{ marginTop: 26 }}>
        Fatura de {MONTHS[d.month % 12].toLowerCase()}
      </div>
      <div style={{ marginTop: 2 }}>
        <Amount cents={cur?.invoice ?? 0} size="md" />
      </div>

      {cards.length === 0 ? (
        <div className="empty" style={{ paddingTop: 40 }}>
          Nenhum cartão cadastrado.
          <button className="btn primary" onClick={() => openForm({ type: "card" })}>
            Adicionar cartão
          </button>
        </div>
      ) : (
        <>
          <div className="card-actions">
            <Link className="btn" href={`/cartoes?card=${cur.id}&m=${monthKey(d.month)}`}>
              Ver fatura
            </Link>
            <div className="arrows">
              <button className="round-btn" disabled={i === 0} onClick={() => setIdx(i - 1)} aria-label="Cartão anterior">
                <Icon name="left" />
              </button>
              <button className="round-btn" disabled={i >= cards.length - 1} onClick={() => setIdx(i + 1)} aria-label="Próximo cartão">
                <Icon name="right" />
              </button>
            </div>
          </div>
          <div className="carousel" {...swipe.handlers}>
            <div
              className={`carousel-track ${swipe.dragging ? "dragging" : ""}`}
              style={{ ["--i" as string]: i, ["--drag" as string]: `${swipe.offset}px` } as React.CSSProperties}
            >
              {cards.map((c, k) => (
                <CreditCard key={c.id} c={c} selected={k === i} onClick={() => setIdx(k)} />
              ))}
            </div>
          </div>
          <div className="section-label">Próximas faturas</div>
          <Invoices upcoming={cur.upcoming} status={cur.status} />
        </>
      )}
    </section>
  );
}

/**
 * Arrastar para os lados troca de cartão (dedo ou mouse). O cartão acompanha o dedo e,
 * passado um trecho, vai para o próximo/anterior; nas pontas ele resiste. Rolagem vertical continua livre.
 */
function useSwipe(i: number, count: number, go: (i: number) => void) {
  const [offset, setOffset] = useState(0);
  const g = useRef<{ id: number; x: number; y: number; dx: number; on: boolean } | null>(null);
  const moved = useRef(false);

  function end(e: PointerEvent<HTMLDivElement>) {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    setOffset(0);
    if (!s.on) return;
    const limit = Math.min(60, e.currentTarget.clientWidth * 0.18);
    if (s.dx <= -limit && i < count - 1) go(i + 1);
    else if (s.dx >= limit && i > 0) go(i - 1);
  }

  return {
    offset,
    dragging: offset !== 0,
    handlers: {
      onPointerDown(e: PointerEvent<HTMLDivElement>) {
        if (count < 2 || (e.pointerType === "mouse" && e.button !== 0)) return;
        g.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false };
        moved.current = false;
      },
      onPointerMove(e: PointerEvent<HTMLDivElement>) {
        const s = g.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x;
        if (!s.on) {
          if (Math.abs(dx) < 8) return;
          if (Math.abs(e.clientY - s.y) > Math.abs(dx)) {
            g.current = null; // gesto vertical: deixa a página rolar
            return;
          }
          s.on = true;
          moved.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // sem captura o arraste ainda funciona enquanto o dedo estiver sobre os cartões
          }
        }
        s.dx = dx;
        const edge = (i === 0 && dx > 0) || (i === count - 1 && dx < 0);
        setOffset(edge ? dx / 3 : dx);
      },
      onPointerUp: end,
      onPointerCancel: end,
      // depois de arrastar, o clique que o navegador dispara no cartão não deve selecioná-lo
      onClickCapture(e: React.MouseEvent) {
        if (!moved.current) return;
        moved.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
    },
  };
}

function Invoices({ upcoming, status }: { upcoming: { month: number; total: number }[]; status: string }) {
  const vals = upcoming.map((u) => u.total);
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const y = (v: number) => (max === min ? 95 : 112 - ((v - min) / (max - min)) * 42); // em px, altura 170
  const xs = [1 / 6, 3 / 6, 5 / 6];
  const pts = upcoming.map((u, k) => ({ x: xs[k] * 300, y: y(u.total) }));
  const line = `M0 ${pts[0].y} ${pts.map((p) => `L${p.x} ${p.y}`).join(" ")} L300 ${pts[2].y}`;
  const slope = (pts[1].y - pts[0].y) / (pts[1].x - pts[0].x);
  const edgeY = pts[0].y + slope * (98 - pts[0].x);
  const area = `M0 ${pts[0].y} L${pts[0].x} ${pts[0].y} L98 ${edgeY} L98 170 L0 170 Z`;
  return (
    <div className="invoices">
      {upcoming.map((u, k) => (
        <div key={u.month} className={`invoice-box ${k === 0 ? "on" : ""}`}>
          <div className="invoice-head">
            <span className="m">{k === 0 ? monthShortLabel(u.month).split(" ")[0] : monthShortLabel(u.month)}</span>
            {k === 0 && <span className={`pill ${status === "Paga" ? "green" : "blue"}`}>{status}</span>}
          </div>
          <span className="v">{brl(u.total)}</span>
        </div>
      ))}
      <svg className="chart" viewBox="0 0 300 170" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="inv-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--blue)" stopOpacity=".28" />
            <stop offset="1" stopColor="var(--blue)" stopOpacity=".04" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#inv-fill)" />
        <path d={line} fill="none" stroke="var(--muted)" strokeWidth="1.2" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>
      {pts.map((p, k) => (
        <span
          key={k}
          style={{
            position: "absolute",
            left: `calc(${(p.x / 300) * 100}% - 5px)`,
            top: p.y - 5,
            width: 10,
            height: 10,
            borderRadius: "50%",
            border: `2px solid ${k === 0 ? "var(--blue)" : "var(--muted)"}`,
            background: "var(--panel)",
            zIndex: 2,
          }}
        />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Moradia

function Moradia({ d, onCustomize }: { d: D } & Tools) {
  const { people } = useApp();
  const [mode, setMode] = useState<"mine" | "group">("mine");
  const m = d.moradia;
  const cur = mode === "mine" ? m.mine : m.group;
  const p = cur.salary > 0 ? (cur.amount / cur.salary) * 100 : 0;
  const scale = m.housingTarget * 2;
  const over = p > m.housingTarget;
  const groupLabel = people.length === 2 ? "Salário do casal" : "Salário do grupo";

  return (
    <section className="panel card">
      <CardTitle title="Moradia" onCustomize={onCustomize} />
      <div className="illus" style={{ top: 30, right: 22 }}>
        <HouseArt size={92} />
      </div>
      <div className="label" style={{ marginTop: 18 }}>
        {mode === "mine" ? "Quanto você gasta pra morar" : people.length === 2 ? "Quanto o casal gasta pra morar" : "Quanto o grupo gasta pra morar"}
      </div>
      <div style={{ marginTop: 2 }}>
        <Amount cents={cur.amount} size="md" />
      </div>
      <div className={`check-line ${over ? "over" : ""}`}>
        <Icon name={over ? "x" : "check"} strokeWidth={2.4} />
        <b>{cur.salary > 0 ? `${pct(Math.round(p))} do salário` : "sem renda cadastrada"}</b>
        <span className="muted">referência: até {m.housingTarget}%</span>
      </div>
      {people.length > 1 && (
        <div className="seg-toggle">
          <button className={mode === "mine" ? "on" : ""} onClick={() => setMode("mine")}>
            Só meu salário
          </button>
          <button className={mode === "group" ? "on" : ""} onClick={() => setMode("group")}>
            {groupLabel}
          </button>
        </div>
      )}
      <div className="gauge">
        <div className="gauge-track">
          <div className={`gauge-fill ${over ? "over" : ""}`} style={{ width: `${Math.min(100, (p / scale) * 100)}%` }} />
        </div>
        <div className="gauge-marker" style={{ left: "calc(50% - 1px)" }}>
          <span>{m.housingTarget}%</span>
        </div>
      </div>
      <div className="gauge-scale">
        <span>0%</span>
        <span>{scale}% do salário</span>
      </div>
      <div className="card-scroll">
      <div className="list-title">O que entra na conta</div>
      {m.items.length === 0 ? (
        <div className="empty">
          Marque contas como “moradia” para ver aqui.
          <button className="btn ghost sm" onClick={onCustomize}>
            Sem gastos de moradia? Trocar este card
          </button>
        </div>
      ) : (
        <div className="tiles">
          {m.items.map((it, k) => (
            <div className="tile" key={k}>
              <span className="tile-ic">
                <Icon name={it.icon} />
              </span>
              <div style={{ minWidth: 0 }}>
                <span className="label">{it.title}</span>
                <span className="money">
                  {it.estimated ? "≈ " : ""}
                  {brl(it.amount)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Gastos por categoria

function Categorias({ v, onCustomize }: { v: Insights["categorias"] } & Tools) {
  const { subcategories } = useApp();
  const subName = (id: string) => subcategories.find((x) => x.id === id)?.name;
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...v.items.map((i) => i.amount));
  const share = (n: number) => {
    const p = Math.round((n / Math.max(1, v.total)) * 100);
    return p < 1 ? "<1%" : pct(p);
  };
  return (
    <section className="panel card">
      <CardTitle title="Gastos por categoria" sub={<span className="sub">· sua parte no cartão</span>} onCustomize={onCustomize} />
      <div className="catd-head">
        <div>
          <div className="label">Compras do mês</div>
          <div style={{ marginTop: 2 }}>
            <Amount cents={v.total} size="md" />
          </div>
          {v.items.length > 0 && (
            <div className="label" style={{ marginTop: 4 }}>
              {v.items.length} {v.items.length === 1 ? "categoria" : "categorias"} · mais em {PURCHASE_CATEGORY_LABEL[v.items[0].key].toLowerCase()}
            </div>
          )}
        </div>
        {v.items.length > 0 && <CategoryDonut items={v.items} total={v.total} hover={hover} onHover={setHover} />}
      </div>
      <div className="card-scroll">
        {v.items.length === 0 ? (
          <div className="empty">Nenhuma compra no cartão neste mês.</div>
        ) : (
          <ul className="catd-list" aria-label="Gasto por categoria">
            {v.items.map((it) => (
              <li
                key={it.key}
                className={hover && hover !== it.key ? "dim" : ""}
                onMouseEnter={() => setHover(it.key)}
                onMouseLeave={() => setHover(null)}
                style={{ ["--c" as string]: PURCHASE_CATEGORY_COLOR[it.key] }}
              >
                <span className="catd-ico" aria-hidden>
                  <Icon name={PURCHASE_CATEGORY_ICON[it.key]} />
                </span>
                <span className="catd-name">{PURCHASE_CATEGORY_LABEL[it.key]}</span>
                <span className="money catd-val">
                  {brl(it.amount)} <small>{share(it.amount)}</small>
                </span>
                <span className="catd-track">
                  <span style={{ width: `${(it.amount / max) * 100}%` }} />
                </span>
                {it.subs.some((x) => subName(x.id)) && (
                  <span className="catd-subs">
                    {it.subs
                      .filter((x) => subName(x.id))
                      .map((x) => (
                        <span key={x.id}>
                          <span>{subName(x.id)}</span>
                          <span className="money">{brl(x.amount)}</span>
                        </span>
                      ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Link className="btn" href="/categorias" style={{ marginTop: 14, flex: "none" }}>
        Ver compras por categoria
      </Link>
    </section>
  );
}

/** Rosca com uma fatia por categoria, cada uma na cor dela, com um respiro entre as fatias. */
function CategoryDonut({ items, total, hover, onHover }: { items: Insights["categorias"]["items"]; total: number; hover: string | null; onHover: (k: string | null) => void }) {
  const r = 34;
  const len = 2 * Math.PI * r;
  const gap = items.length > 1 ? 2 : 0;
  let at = 0;
  return (
    <svg className="catd-donut" viewBox="0 0 88 88" width="88" height="88" role="img" aria-label="Divisão do gasto por categoria">
      <circle cx="44" cy="44" r={r} fill="none" stroke="var(--panel-3)" strokeWidth="12" />
      {items.map((it) => {
        const seg = (it.amount / Math.max(1, total)) * len;
        const dash = Math.max(0.8, seg - gap);
        const el = (
          <circle
            key={it.key}
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke={PURCHASE_CATEGORY_COLOR[it.key]}
            strokeWidth={hover === it.key ? 14 : 12}
            strokeDasharray={`${dash} ${len - dash}`}
            strokeDashoffset={-at}
            transform="rotate(-90 44 44)"
            opacity={hover && hover !== it.key ? 0.3 : 1}
            onMouseEnter={() => onHover(it.key)}
            onMouseLeave={() => onHover(null)}
          >
            <title>{`${PURCHASE_CATEGORY_LABEL[it.key]}: ${brl(it.amount)}`}</title>
          </circle>
        );
        at += seg;
        return el;
      })}
    </svg>
  );
}

// ------------------------------------------------------------------ Próximos meses

function Proximos({ v, onCustomize }: { v: Insights["proximos"] } & Tools) {
  const worst = v.reduce((a, b) => (b.sobra < a.sobra ? b : a), v[0]);
  const max = Math.max(1, ...v.map((r) => Math.abs(r.sobra)));
  const noIncome = v.every((r) => r.salary === 0);
  return (
    <section className="panel card">
      <CardTitle title="Próximos meses" onCustomize={onCustomize} />
      <div className="label" style={{ marginTop: 18 }}>
        Menor sobra prevista · {monthShortLabel(worst.month)}
      </div>
      <div style={{ marginTop: 2, color: worst.sobra < 0 ? "var(--red)" : undefined }}>
        <Amount cents={worst.sobra} size="md" />
      </div>
      {noIncome && (
        <div className="label" style={{ marginTop: 6 }}>
          Cadastre sua renda para ver a sobra de cada mês.
        </div>
      )}
      <div className="card-scroll">
      <div className="list-title">Sobra prevista</div>
      {v.map((r) => (
        <div className="row outlook" key={r.month}>
          <span className="m">{monthShortLabel(r.month)}</span>
          <span className="outlook-track">
            <span className={r.sobra < 0 ? "neg" : ""} style={{ width: `${(Math.abs(r.sobra) / max) * 100}%` }} />
          </span>
          <span className="money" style={{ color: r.sobra < 0 ? "var(--red)" : undefined }}>
            {brl(r.sobra)}
          </span>
        </div>
      ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Assinaturas e parcelas

function Assinaturas({ v, onCustomize }: { v: Insights["assinaturas"] } & Tools) {
  const empty = v.subscriptions.length === 0 && v.installments.length === 0;
  return (
    <section className="panel card">
      <CardTitle title="Assinaturas e parcelas" onCustomize={onCustomize} />
      <div className="illus" style={{ top: 22, right: 30 }}>
        <CardArt size={80} />
      </div>
      <div className="label" style={{ marginTop: 18 }}>
        Comprometido no cartão este mês
      </div>
      <div style={{ marginTop: 2 }}>
        <Amount cents={v.subscriptionsTotal + v.installmentsTotal} size="md" />
      </div>
      <div className="label" style={{ marginTop: 6 }}>
        {brl(v.subscriptionsTotal)} em assinaturas · {brl(v.installmentsTotal)} em parcelas
      </div>
      <div className="card-scroll">
      {empty && <div className="empty">Nenhuma assinatura ou parcela neste mês.</div>}
      {v.subscriptions.length > 0 && (
        <>
          <div className="list-title">Assinaturas</div>
          {v.subscriptions.map((s) => (
            <div className="row" key={s.id}>
              <span className="t">{s.title}</span>
              {s.shared && <span className="pill gray">dividida</span>}
              <span className="money">{brl(s.amount)}</span>
            </div>
          ))}
        </>
      )}
      {v.installments.length > 0 && (
        <>
          <div className="list-title">
            Parcelas <span className="faint" style={{ fontWeight: 400 }}>· ainda faltam {brl(v.remaining)}</span>
          </div>
          {v.installments.map((s) => (
            <div className="row" key={s.id}>
              <span className="t">
                {s.title} <span className="faint">· {s.index}/{s.total}</span>
              </span>
              <span className="faint" style={{ fontSize: 11 }}>
                até {monthShortLabel(s.lastMonth)}
              </span>
              <span className="money">{brl(s.amount)}</span>
            </div>
          ))}
        </>
      )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ Reserva

function Reserva({ v, onCustomize }: { v: Insights["reserva"] } & Tools) {
  const p = v.goal > 0 ? Math.min(100, (v.total / v.goal) * 100) : 0;
  return (
    <section className="panel card">
      <CardTitle title="Reserva" onCustomize={onCustomize} />
      <div className="illus" style={{ top: 18, right: 22 }}>
        <WalletArt size={92} />
      </div>
      <div className="label" style={{ marginTop: 18 }}>
        Guardado até agora
      </div>
      <div style={{ marginTop: 2 }}>
        <Amount cents={v.total} size="md" />
      </div>
      <div className="check-line">
        {v.goal > 0 ? (
          v.total >= v.goal ? (
            <>
              <Icon name="check" strokeWidth={2.4} />
              <b>Meta de {brl(v.goal)} alcançada</b>
            </>
          ) : (
            <span className="muted">
              faltam <b style={{ color: "var(--text-2)" }}>{brl(v.goal - v.total)}</b> para a meta de {brl(v.goal)}
            </span>
          )
        ) : (
          <span className="muted">Nenhuma meta definida</span>
        )}
      </div>
      <div className="gauge" style={{ marginTop: 18 }}>
        <div className="gauge-track">
          <div className="gauge-fill" style={{ width: `${p}%` }} />
        </div>
      </div>
      <div className="gauge-scale">
        <span>{pct(Math.round(p))}</span>
        <span>{v.goal > 0 ? brl(v.goal) : "sem meta"}</span>
      </div>
      <div className="card-scroll">
      <div className="list-title">Últimas movimentações</div>
      {v.recent.length === 0 && <div className="empty">Nada guardado ainda.</div>}
      {v.recent.map((r) => (
        <div className="row" key={r.id}>
          <span className="t">{r.description}</span>
          <span className="money" style={{ color: r.amount < 0 ? "var(--red)" : "var(--green)" }}>
            {r.amount < 0 ? "− " : "+ "}
            {brl(Math.abs(r.amount))}
          </span>
        </div>
      ))}
      </div>
      <Link className="btn" href="/reserva" style={{ marginTop: 14, flex: "none" }}>
        Abrir reserva
      </Link>
    </section>
  );
}

/** Card Reserva mostrando um planejamento: quanto deve haver no mês do plano e a caixinha dele. */
function ReservaPlano({ p, onCustomize }: { p: PlanGlance } & Tools) {
  const has = p.cost != null && p.cost > 0;
  const ok = has && p.total >= p.cost!;
  const box = p.box;
  const prog = box && box.goal > 0 ? Math.min(100, Math.max(0, (box.balance / box.goal) * 100)) : 0;
  return (
    <section className="panel card">
      <CardTitle title="Reserva" sub={<span className="sub">· planejamento</span>} onCustomize={onCustomize} />
      <div className="illus" style={{ top: 18, right: 22 }}>
        <WalletArt size={92} />
      </div>
      <div className="plan-glance-name">
        <b>{p.name}</b>
        <span className="label">{monthLabel(p.targetMonth)}</span>
      </div>
      <div className="label" style={{ marginTop: 12 }}>
        Em {MONTHS[p.targetMonth % 12].toLowerCase()} {p.plural ? "vocês devem" : "você deve"} ter
      </div>
      <div style={{ marginTop: 2, color: p.total < 0 ? "var(--red)" : undefined }}>
        <Amount cents={p.total} size="md" />
      </div>
      <div className="check-line">
        {has ? (
          ok ? (
            <>
              <Icon name="check" strokeWidth={2.4} />
              <b>Cabe: sobram {brl(p.total - p.cost!)}</b>
            </>
          ) : (
            <span className="muted">
              faltam <b style={{ color: "var(--red)" }}>{brl(p.cost! - p.total)}</b> para os {brl(p.cost!)}
              {p.fitMonth != null ? ` · cabe em ${monthShortLabel(p.fitMonth)}` : ""}
            </span>
          )
        ) : (
          <span className="muted">Custo ainda não definido</span>
        )}
      </div>
      <div className="card-scroll">
        {box ? (
          <>
            <div className="list-title">Caixinha {box.name}</div>
            <div className="gauge" style={{ marginTop: 8 }}>
              <div className="gauge-track">
                <div className="gauge-fill" style={{ width: `${prog}%` }} />
              </div>
            </div>
            <div className="gauge-scale">
              <span>
                {brl(box.balance)} guardados{box.goal > 0 ? ` · ${pct(Math.round(prog))}` : ""}
              </span>
              <span>{box.goal > 0 ? brl(box.goal) : "sem meta"}</span>
            </div>
          </>
        ) : (
          <div className="empty">Sem caixinha ligada. Crie uma no planejamento para acompanhar o que já foi guardado.</div>
        )}
      </div>
      <Link className="btn" href={`/planejamento/${p.id}`} style={{ marginTop: 14, flex: "none" }}>
        Abrir planejamento
      </Link>
    </section>
  );
}

// ------------------------------------------------------------------ Destaque (estimados)

function Highlight({ h }: { h: D["highlights"][number] }) {
  return (
    <section className="panel hl">
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="card-title">{h.title}</div>
        <div className="amount-row">
          <Amount cents={h.amount} size="md" approx />
          <span className="pill amber">estimado</span>
          {h.shared && <span className="label">sua parte ≈ {brl(h.myShare)}</span>}
        </div>
        {h.note && (
          <div className="label" style={{ marginTop: 6 }}>
            {h.note}
          </div>
        )}
      </div>
      {h.icon === "tool" ? <HelmetArt size={86} /> : h.icon === "home" || h.icon === "key" ? <HouseArt size={80} /> : <CalendarArt size={76} />}
    </section>
  );
}
