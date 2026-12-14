"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { CARD_BANKS, CARD_NETWORKS, NETWORK_LABELS, designKey, findBank, parseDesign } from "@/lib/card-designs";
import { MONTHS, currentMonth, monthLabel, monthNum, monthYear, toMonth } from "@/lib/month";
import { useApp } from "./AppProvider";
import { CreditCard } from "./CreditCard";
import Link from "next/link";
import { Field, Modal, MoneyInput, Switch } from "./ui";
import { thirteenthIn } from "@/lib/finance";
import { brl } from "@/lib/money";
import { TERMINATION_KINDS, estimateTermination, type TerminationKindT } from "@/lib/termination";
import { SplitEditor, splitPayload, splitValueOf, type SplitValue } from "./split/SplitEditor";
import type { PurchaseSplitIn } from "@/lib/finance";

export interface BillData {
  id: string;
  payerId: string;
  title: string;
  amount: number;
  dueDay: number;
  category: string;
  shared: boolean;
  housing: boolean;
  estimated: boolean;
  icon: string;
  note: string | null;
  startMonth: number;
  endMonth: number | null;
}
export interface PurchaseData {
  id: string;
  cardId: string;
  description: string;
  amount: number;
  installments: number;
  firstMonth: number;
  recurring: boolean;
  endMonth: number | null;
  /** dividida pela regra da casa */
  shared: boolean;
  /** EQUAL | SHARES | VALUES: como dividir com as pessoas de `splits` */
  splitMode: string;
  /** cotas de quem pagou no cartão (modo SHARES) */
  ownerWeight: number;
  /** pessoas com quem a compra é dividida (do grupo ou de fora) */
  splits: PurchaseSplitIn[];
  /** só controle: não soma na fatura */
  offInvoice: boolean;
  /** veio do Open Finance e ainda não foi conferida com a fatura importada */
  provisional?: boolean;
  /** categoria escolhida só para esta compra (null = a das palavras-chave) */
  category?: string | null;
}
export interface IncomeData {
  id: string;
  userId: string;
  description: string;
  amount: number;
  startMonth: number;
  endMonth: number | null;
  thirteenth?: boolean;
  thirteenthMode?: "DECEMBER" | "SPLIT";
  excludeFromSplit?: boolean;
  /** criada por uma demissão */
  terminationId?: string | null;
}
export interface CardData {
  id: string;
  ownerId: string;
  bank: string;
  name: string;
  color: string;
  design?: string;
  network?: string;
  last4?: string;
  closingDay: number;
  dueDay: number;
  limit: number;
  housing: boolean;
  archived: boolean;
}

/** Alerta de gasto futuro: só aviso, não entra nas contas. */
export interface AlertData {
  id: string;
  message: string;
  amount: number;
  /** "AAAA-MM-DD" ou null (sem data limite) */
  dueDate: string | null;
  resolved: boolean;
}

export type FormRequest =
  | { type: "bill"; initial?: Partial<BillData> }
  | { type: "purchase"; initial?: Partial<PurchaseData> }
  | { type: "income"; initial?: Partial<IncomeData> }
  | { type: "card"; initial?: Partial<CardData> }
  | { type: "alert"; initial?: Partial<AlertData> }
  | { type: "termination"; income: IncomeData };

export const CATEGORY_LABEL: Record<string, string> = {
  MORADIA: "Moradia",
  CASA: "Casa",
  PESSOAL: "Pessoal",
  RESERVA: "Reserva",
  FAMILIA: "Família",
  SAUDE: "Saúde",
  EDUCACAO: "Educação",
  TRANSPORTE: "Transporte",
  OUTROS: "Outros",
};
export const ICON_LABEL: Record<string, string> = {
  receipt: "Conta",
  key: "Chave (aluguel)",
  building: "Prédio (condomínio)",
  home: "Casa",
  bolt: "Luz",
  wifi: "Internet",
  water: "Água",
  flame: "Gás",
  card: "Cartão",
  piggy: "Cofrinho",
  heart: "Coração",
  car: "Carro",
  book: "Livro",
  cart: "Mercado",
  tool: "Obra / reforma",
};
export const CARD_COLORS = ["#1f2023", "#ec7000", "#820ad1", "#cc0000", "#1f4fd1", "#0b7a3e", "#b8892d", "#4b5563"];

type Recurrence = "monthly" | "once" | "months";

function recurrenceOf(start: number, end: number | null | undefined): { mode: Recurrence; n: number } {
  if (end == null) return { mode: "monthly", n: 12 };
  if (end === start) return { mode: "once", n: 1 };
  return { mode: "months", n: end - start + 1 };
}

function RecurrenceField({
  mode,
  n,
  start,
  onMode,
  onN,
}: {
  mode: Recurrence;
  n: number;
  start: number;
  onMode: (m: Recurrence) => void;
  onN: (n: number) => void;
}) {
  return (
    <div className="field-row">
      <Field label="Repetição" hint={`A partir de ${monthLabel(start)}`}>
        <select className="input" value={mode} onChange={(e) => onMode(e.target.value as Recurrence)}>
          <option value="monthly">Todo mês</option>
          <option value="once">Só neste mês</option>
          <option value="months">Por alguns meses</option>
        </select>
      </Field>
      {mode === "months" ? (
        <Field label="Quantos meses">
          <input
            className="input"
            type="number"
            min={2}
            max={120}
            value={n}
            onChange={(e) => onN(Math.max(2, Number(e.target.value) || 2))}
          />
        </Field>
      ) : (
        <div />
      )}
    </div>
  );
}

/** Escolha de mês + ano (índice de mês). Selects nativos para funcionar igual em todo navegador. */
export function MonthSelect({ value, onChange, min }: { value: number; onChange: (m: number) => void; min?: number }) {
  const year = monthYear(value);
  const now = monthYear(currentMonth());
  const from = Math.min(now - 5, year, min != null ? monthYear(min) : year);
  const years = Array.from({ length: Math.max(now + 5, year) - from + 1 }, (_, i) => from + i);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 8 }}>
      <select className="input" aria-label="Mês" value={monthNum(value)} onChange={(e) => onChange(toMonth(year, Number(e.target.value)))}>
        {MONTHS.map((name, i) => (
          <option key={name} value={i + 1} disabled={min != null && toMonth(year, i + 1) < min}>
            {name}
          </option>
        ))}
      </select>
      <select
        className="input"
        aria-label="Ano"
        value={year}
        onChange={(e) => {
          const m = toMonth(Number(e.target.value), monthNum(value));
          onChange(min != null ? Math.max(min, m) : m);
        }}
      >
        {years.map((y) => (
          <option key={y} value={y} disabled={min != null && y < monthYear(min)}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}

type IncomeEnd = "none" | "once" | "until";

function useSubmit(onClose: () => void) {
  const router = useRouter();
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(method: string, url: string, data?: unknown, ok?: string) {
    setBusy(true);
    setError(null);
    try {
      await api(method, url, data);
      router.refresh();
      onClose();
      if (ok) toast(ok);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run };
}

function Footer({
  busy,
  onClose,
  onDelete,
  label = "Salvar",
}: {
  busy: boolean;
  onClose: () => void;
  onDelete?: () => void;
  label?: string;
}) {
  return (
    <>
      {onDelete && (
        <button type="button" className="btn danger ghost" style={{ marginRight: "auto" }} onClick={onDelete} disabled={busy}>
          Excluir
        </button>
      )}
      <button type="button" className="btn" onClick={onClose}>
        Cancelar
      </button>
      <button type="submit" form="nc-form" className="btn primary" disabled={busy}>
        {busy ? "Salvando…" : label}
      </button>
    </>
  );
}

// ---------------------------------------------------------------- Conta

function BillForm({ initial, onClose }: { initial?: Partial<BillData>; onClose: () => void }) {
  const { people, viewerId, month } = useApp();
  const editing = Boolean(initial?.id);
  const start = initial?.startMonth ?? month;
  const rec = recurrenceOf(start, editing ? initial?.endMonth : null);
  const [f, setF] = useState({
    title: initial?.title ?? "",
    amount: initial?.amount ?? 0,
    dueDay: initial?.dueDay ?? 5,
    category: initial?.category ?? "CASA",
    payerId: initial?.payerId ?? viewerId,
    shared: initial?.shared ?? people.length > 1,
    housing: initial?.housing ?? false,
    estimated: initial?.estimated ?? false,
    icon: initial?.icon ?? "receipt",
    note: initial?.note ?? "",
  });
  const [mode, setMode] = useState<Recurrence>(rec.mode);
  const [n, setN] = useState(rec.n);
  const { busy, error, run } = useSubmit(onClose);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const endMonth = mode === "monthly" ? null : mode === "once" ? start : start + n - 1;
    const data = { ...f, note: f.note || null, startMonth: start, endMonth };
    if (editing) run("PATCH", `/api/bills/${initial!.id}`, data, "Conta atualizada");
    else run("POST", "/api/bills", data, "Conta adicionada");
  }

  return (
    <Modal
      title={editing ? "Editar conta" : "Nova conta"}
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          onClose={onClose}
          onDelete={
            editing
              ? () => confirm("Excluir esta conta de todos os meses?") && run("DELETE", `/api/bills/${initial!.id}`, undefined, "Conta excluída")
              : undefined
          }
        />
      }
    >
      <form id="nc-form" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <Field label="Nome da conta">
          <input className="input" autoFocus value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ex.: Aluguel" required maxLength={120} />
        </Field>
        <div className="field-row">
          <Field label="Valor">
            <MoneyInput value={f.amount} onChange={(v) => set("amount", v)} />
          </Field>
          <Field label="Dia do vencimento">
            <input className="input" type="number" min={1} max={31} value={f.dueDay} onChange={(e) => set("dueDay", Number(e.target.value))} required />
          </Field>
        </div>
        <div className="field-row">
          <Field label="Categoria">
            <select className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Quem paga">
            <select className="input" value={f.payerId} onChange={(e) => set("payerId", e.target.value)}>
              {people.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.userId === viewerId ? `${p.name} (você)` : p.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <RecurrenceField mode={mode} n={n} start={start} onMode={setMode} onN={setN} />
        <Switch checked={f.shared} onChange={(v) => set("shared", v)} label="Conta da casa" hint="Dividida entre todas as pessoas do grupo" />
        <Switch checked={f.housing} onChange={(v) => set("housing", v)} label="Entra no custo de moradia" hint="Aluguel, condomínio, luz, internet…" />
        <Switch checked={f.estimated} onChange={(v) => set("estimated", v)} label="Valor estimado" hint="Aparece com ≈ e em destaque no painel" />
        <div className="field-row">
          <Field label="Ícone">
            <select className="input" value={f.icon} onChange={(e) => set("icon", e.target.value)}>
              {Object.entries(ICON_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Observação">
            <input className="input" value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="Opcional" maxLength={200} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Compra no cartão

function PurchaseForm({ initial, onClose }: { initial?: Partial<PurchaseData>; onClose: () => void }) {
  const { cards, month, openForm, viewerId } = useApp();
  const editing = Boolean(initial?.id);
  const [f, setF] = useState({
    cardId: initial?.cardId ?? cards[0]?.id ?? "",
    description: initial?.description ?? "",
    amount: initial?.amount ?? 0,
    installments: initial?.installments ?? 1,
    firstMonth: initial?.firstMonth ?? month,
    recurring: initial?.recurring ?? false,
    offInvoice: initial?.offInvoice ?? false,
  });
  const [split, setSplit] = useState<SplitValue>(() => splitValueOf(initial ?? {}));
  const { busy, error, run } = useSubmit(onClose);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  // faturas ao redor do mês atual, mais a da própria compra (pode ser antiga)
  const invoiceOptions = [...new Set([f.firstMonth, month - 1, month, month + 1, month + 2])].sort((a, b) => a - b);

  if (cards.length === 0) {
    return (
      <Modal title="Nova compra no cartão" onClose={onClose}>
        <div className="modal-body">
          <div className="empty">
            Cadastre um cartão primeiro.
            <button className="btn primary" onClick={() => openForm({ type: "card" })}>
              Cadastrar cartão
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // quem paga o cartão escolhido não entra entre as pessoas da divisão
    const data = { ...f, ...splitPayload({ ...split, splits: split.splits.filter((s) => s.userId !== ownerId) }) };
    if (editing) run("PATCH", `/api/purchases/${initial!.id}`, data, "Compra atualizada");
    else run("POST", "/api/purchases", data, "Compra adicionada");
  }

  const per = f.installments > 1 ? Math.floor(f.amount / f.installments) : f.amount;
  const ownerId = cards.find((c) => c.id === f.cardId)?.ownerId ?? viewerId;

  return (
    <Modal
      title={editing ? "Editar compra" : "Nova compra no cartão"}
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          onClose={onClose}
          onDelete={editing ? () => confirm("Excluir esta compra?") && run("DELETE", `/api/purchases/${initial!.id}`, undefined, "Compra excluída") : undefined}
        />
      }
    >
      <form id="nc-form" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <Field label="Cartão">
          <select className="input" value={f.cardId} onChange={(e) => set("cardId", e.target.value)}>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Descrição">
          <input className="input" autoFocus value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Ex.: Mercado" required maxLength={120} />
        </Field>
        <div className="field-row">
          <Field label={f.recurring ? "Valor mensal" : "Valor total"}>
            <MoneyInput value={f.amount} onChange={(v) => set("amount", v)} />
          </Field>
          <Field label="Parcelas" hint={!f.recurring && f.installments > 1 ? `${f.installments}x de ~R$ ${(per / 100).toFixed(2).replace(".", ",")}` : undefined}>
            <select className="input" value={f.installments} disabled={f.recurring} onChange={(e) => set("installments", Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, i) => i + 1).map((i) => (
                <option key={i} value={i}>
                  {i === 1 ? "À vista" : `${i}x`}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Fatura da primeira parcela">
          <select className="input" value={f.firstMonth} onChange={(e) => set("firstMonth", Number(e.target.value))}>
            {invoiceOptions.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </Field>
        <Switch checked={f.recurring} onChange={(v) => set("recurring", v)} label="Assinatura (cobra todo mês)" hint="Streaming, academia, apps…" />
        <SplitEditor value={split} onChange={setSplit} amount={f.amount} ownerId={ownerId} onNavigate={onClose} />
        {(split.splits.length > 0 || f.offInvoice) && (
          <Switch
            checked={f.offInvoice}
            onChange={(v) => set("offInvoice", v)}
            label="Não somar na fatura"
            hint="Use quando este valor já está dentro de outra compra da fatura (ex.: fatura importada). Continua contando no que a pessoa deve."
          />
        )}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Renda

function IncomeForm({ initial, onClose }: { initial?: Partial<IncomeData>; onClose: () => void }) {
  const { people, viewerId, isOwner, month } = useApp();
  const editing = Boolean(initial?.id);
  const initialStart = initial?.startMonth ?? month;
  const initialEnd = editing ? (initial?.endMonth ?? null) : null;
  const [start, setStart] = useState(initialStart);
  const [endMode, setEndMode] = useState<IncomeEnd>(initialEnd == null ? "none" : initialEnd === initialStart ? "once" : "until");
  const [end, setEnd] = useState(initialEnd ?? initialStart + 11);
  const [f, setF] = useState({
    userId: initial?.userId ?? viewerId,
    description: initial?.description ?? "Salário",
    amount: initial?.amount ?? 0,
    thirteenth: initial?.thirteenth ?? true,
    thirteenthMode: (initial?.thirteenthMode ?? "DECEMBER") as "DECEMBER" | "SPLIT",
    excludeFromSplit: initial?.excludeFromSplit ?? false,
  });
  const { busy, error, run } = useSubmit(onClose);

  function pickStart(m: number) {
    setStart(m);
    if (end < m) setEnd(m);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const endMonth = endMode === "none" ? null : endMode === "once" ? start : Math.max(start, end);
    // renda de um mês só não tem décimo terceiro
    const data = { ...f, thirteenth: endMonth !== start && f.thirteenth, startMonth: start, endMonth };
    if (editing) run("PATCH", `/api/incomes/${initial!.id}`, data, "Renda atualizada");
    else run("POST", "/api/incomes", data, "Renda adicionada");
  }

  return (
    <Modal
      title={editing ? "Editar renda" : "Nova renda"}
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          onClose={onClose}
          onDelete={editing ? () => confirm("Excluir esta renda?") && run("DELETE", `/api/incomes/${initial!.id}`, undefined, "Renda excluída") : undefined}
        />
      }
    >
      <form id="nc-form" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        {isOwner && people.length > 1 && (
          <Field label="De quem é a renda">
            <select className="input" value={f.userId} onChange={(e) => setF({ ...f, userId: e.target.value })}>
              {people.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.userId === viewerId ? `${p.name} (você)` : p.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Descrição">
          <input className="input" autoFocus value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required maxLength={120} />
        </Field>
        <Field label="Valor líquido mensal">
          <MoneyInput value={f.amount} onChange={(v) => setF({ ...f, amount: v })} />
        </Field>
        <div className="field-row">
          <Field label="Começou em" hint="Primeiro mês em que essa renda entra nas contas">
            <MonthSelect value={start} onChange={pickStart} />
          </Field>
          <Field label="Até quando">
            <select className="input" value={endMode} onChange={(e) => setEndMode(e.target.value as IncomeEnd)}>
              <option value="none">Sem data de fim</option>
              <option value="until">Até um mês específico</option>
              <option value="once">Só no mês de início</option>
            </select>
          </Field>
        </div>
        {endMode === "until" && (
          <Field label="Último mês" hint={`De ${monthLabel(start)} a ${monthLabel(Math.max(start, end))}`}>
            <MonthSelect value={Math.max(start, end)} onChange={setEnd} min={start} />
          </Field>
        )}
        {endMode !== "once" && (
          <>
            <Switch
              checked={f.thirteenth}
              onChange={(v) => setF({ ...f, thirteenth: v })}
              label="Contempla o décimo terceiro"
              hint="Soma o 13º nas contas, projeções e gráficos de fim de ano"
            />
            {f.thirteenth && (
              <Field label="Como você recebe o 13º?" hint="Entra nas contas do mês seguinte ao recebimento, como as faturas">
                <select
                  className="input"
                  value={f.thirteenthMode}
                  onChange={(e) => setF({ ...f, thirteenthMode: e.target.value as "DECEMBER" | "SPLIT" })}
                >
                  <option value="DECEMBER">De uma vez, em dezembro (salário em dobro)</option>
                  <option value="SPLIT">Em duas parcelas: metade em novembro, metade em dezembro</option>
                </select>
              </Field>
            )}
          </>
        )}
        <Switch
          checked={f.excludeFromSplit}
          onChange={(v) => setF({ ...f, excludeFromSplit: v })}
          label="Não conta na divisão da casa"
          hint="Entra no caixa, mas não aumenta a parte que essa pessoa paga. Bom para FGTS, rescisão e prêmios."
        />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Demissão

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const monthsLabel = (a: number, b: number) => (a === b ? monthLabel(a) : `${monthLabel(a)} a ${monthLabel(b)}`);

interface ItemEdit {
  amount?: number;
  startMonth?: number;
  off?: boolean;
}

function TerminationForm({ income, onClose }: { income: IncomeData; onClose: () => void }) {
  const { person } = useApp();
  const [f, setF] = useState({
    kind: "SEM_JUSTA_CAUSA" as TerminationKindT,
    admission: "",
    termination: todayIso(),
    salary: income.amount,
    noticePaid: true,
    vestedVacation: false,
    knowsFgts: false,
    fgtsBalance: 0,
    fgtsAnniversary: false,
    unemployment: true,
    priorClaims: 0,
  });
  const [edits, setEdits] = useState<Record<string, ItemEdit>>({});
  const [lastSalary, setLastSalary] = useState<number | null>(null);
  const { busy, error, run } = useSubmit(onClose);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const fired = f.kind === "SEM_JUSTA_CAUSA" || f.kind === "ACORDO";
  const valid = ISO.test(f.admission) && ISO.test(f.termination) && f.admission <= f.termination;

  let est: ReturnType<typeof estimateTermination> | null = null;
  if (valid) {
    const input = { ...f, fgtsBalance: f.knowsFgts ? f.fgtsBalance : null };
    const base = estimateTermination(input);
    const lastSalaryMonth = Math.max(income.startMonth, lastSalary ?? base.lastSalaryMonth);
    // 13º do ano da saída que a renda cadastrada ainda vai contar, para não somar duas vezes
    const y = Number(f.termination.slice(0, 4));
    const ended = { ...income, endMonth: income.endMonth == null ? lastSalaryMonth : Math.min(income.endMonth, lastSalaryMonth) };
    const counted = thirteenthIn(ended, toMonth(y, 12)) + thirteenthIn(ended, toMonth(y + 1, 1));
    est = { ...(counted > 0 ? estimateTermination({ ...input, thirteenthCounted: counted }) : base), lastSalaryMonth };
  }
  const items = (est?.items ?? []).map((it) => {
    const e = edits[it.key] ?? {};
    const start = e.startMonth ?? it.startMonth;
    return { ...it, amount: e.amount ?? it.amount, startMonth: start, endMonth: start + (it.endMonth - it.startMonth), off: e.off ?? false };
  });
  const edit = (key: string, e: ItemEdit) => setEdits((x) => ({ ...x, [key]: { ...x[key], ...e } }));
  const total = items.filter((i) => !i.off).reduce((s, i) => s + i.amount * (i.endMonth - i.startMonth + 1), 0);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!est) return;
    run(
      "POST",
      `/api/incomes/${income.id}/termination`,
      {
        kind: f.kind,
        date: f.termination,
        lastSalaryMonth: est.lastSalaryMonth,
        items: items
          .filter((i) => !i.off && i.amount > 0)
          .map(({ description, amount, startMonth, endMonth }) => ({ description, amount, startMonth, endMonth })),
      },
      "Demissão registrada",
    );
  }

  const name = person(income.userId)?.name;
  return (
    <Modal title="Registrar demissão" wide onClose={onClose} footer={<Footer busy={busy} onClose={onClose} label="Registrar demissão" />}>
      <form id="nc-form" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <p className="label" style={{ margin: 0 }}>
          Encerra <b>{income.description}</b>
          {name ? ` de ${name}` : ""} e lança o que ainda vai entrar. Os valores são estimativas brutas: confira e ajuste pelo termo de rescisão.
        </p>
        <Field label="Tipo de saída" hint={TERMINATION_KINDS.find((k) => k.k === f.kind)?.d}>
          <select className="input" value={f.kind} onChange={(e) => set("kind", e.target.value as TerminationKindT)}>
            {TERMINATION_KINDS.map((k) => (
              <option key={k.k} value={k.k}>
                {k.t}
              </option>
            ))}
          </select>
        </Field>
        <div className="field-row">
          <Field label="Data de admissão">
            <input className="input" type="date" required value={f.admission} max={f.termination} onChange={(e) => set("admission", e.target.value)} />
          </Field>
          <Field label="Último dia de trabalho">
            <input className="input" type="date" required value={f.termination} min={f.admission || undefined} onChange={(e) => set("termination", e.target.value)} />
          </Field>
        </div>
        <Field label="Salário bruto" hint="O do holerite, antes dos descontos. Começa com o valor da renda cadastrada.">
          <MoneyInput value={f.salary} onChange={(v) => set("salary", v)} />
        </Field>
        {fired && (
          <Field label="Aviso prévio">
            <select className="input" value={f.noticePaid ? "1" : "0"} onChange={(e) => set("noticePaid", e.target.value === "1")}>
              <option value="1">Indenizado (a empresa paga e a pessoa sai antes)</option>
              <option value="0">Trabalhado (a data acima já é o fim do aviso)</option>
            </select>
          </Field>
        )}
        <Switch checked={f.vestedVacation} onChange={(v) => set("vestedVacation", v)} label="Tem férias vencidas" hint="Um período de 12 meses completo sem ter tirado as férias" />
        {fired && (
          <>
            <Switch
              checked={f.knowsFgts}
              onChange={(v) => set("knowsFgts", v)}
              label="Sei o saldo do FGTS desta empresa"
              hint={f.knowsFgts ? undefined : "Sem o saldo, o app estima 8% do salário por mês de casa"}
            />
            {f.knowsFgts && (
              <Field label="Saldo do FGTS" hint="Está no app FGTS, na conta desta empresa">
                <MoneyInput value={f.fgtsBalance} onChange={(v) => set("fgtsBalance", v)} />
              </Field>
            )}
            <Switch checked={f.fgtsAnniversary} onChange={(v) => set("fgtsAnniversary", v)} label="Aderiu ao saque-aniversário" hint="Nesse caso só a multa é sacada; o saldo fica no FGTS" />
          </>
        )}
        {f.kind === "SEM_JUSTA_CAUSA" && (
          <>
            <Switch checked={f.unemployment} onChange={(v) => set("unemployment", v)} label="Vai pedir o seguro-desemprego" />
            {f.unemployment && (
              <Field label="Já recebeu o seguro antes?" hint="Muda a carência e o número de parcelas">
                <select className="input" value={f.priorClaims} onChange={(e) => set("priorClaims", Number(e.target.value))}>
                  <option value={0}>Nunca</option>
                  <option value={1}>Uma vez</option>
                  <option value={2}>Duas vezes ou mais</option>
                </select>
              </Field>
            )}
          </>
        )}

        {!est && <p className="label">Preencha a data de admissão para ver a estimativa.</p>}
        {est && (
          <>
            <Field label="Último salário entra nas contas de" hint="Depois desse mês o salário para de contar. Os meses do app ficam um à frente do recebimento.">
              <MonthSelect value={est.lastSalaryMonth} onChange={setLastSalary} min={income.startMonth} />
            </Field>
            <div className="list-title">O que ainda vai entrar</div>
            {items.length === 0 && <p className="label">Nada a receber neste tipo de saída.</p>}
            {items.map((it) => (
              <div key={it.key} style={{ padding: "10px 0", borderTop: "1px solid var(--border-2)", opacity: it.off ? 0.5 : 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <input
                    type="checkbox"
                    aria-label={`Lançar ${it.description}`}
                    checked={!it.off}
                    onChange={(e) => edit(it.key, { off: !e.target.checked })}
                    style={{ appearance: "auto", width: 16, height: 16, background: "none" }}
                  />
                  <b style={{ flex: 1 }}>{it.description}</b>
                  <div style={{ width: 150 }}>
                    <MoneyInput value={it.amount} onChange={(v) => edit(it.key, { amount: v })} />
                  </div>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 6, paddingLeft: 24 }}>
                  <small className="label" style={{ flex: "1 1 180px" }}>
                    {it.note}
                    {it.endMonth > it.startMonth && ` · ${monthsLabel(it.startMonth, it.endMonth)}`}
                  </small>
                  <div style={{ flex: "0 1 230px" }}>
                    <MonthSelect value={it.startMonth} onChange={(m) => edit(it.key, { startMonth: m })} />
                  </div>
                </div>
              </div>
            ))}
            {items.length > 0 && (
              <div className="row" style={{ borderTop: "1px solid var(--border-2)" }}>
                <span className="t">
                  <b>Total previsto</b>
                  <small className="label" style={{ display: "block" }}>Entra no caixa e no planejamento, mas não muda a divisão da casa</small>
                </span>
                <b className="money">{brl(total)}</b>
              </div>
            )}
          </>
        )}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Cartão

function CardForm({ initial, onClose }: { initial?: Partial<CardData>; onClose: () => void }) {
  const { people, viewerId } = useApp();
  const editing = Boolean(initial?.id);
  const known = parseDesign(initial?.design);
  // banco do catálogo ("" = outro banco, com nome e cor livres) e a versão escolhida dele
  const [bankId, setBankId] = useState(known?.bank.id ?? (editing ? "" : CARD_BANKS[0].id));
  const [versionId, setVersionId] = useState(known?.design.id ?? CARD_BANKS[0].designs[0].id);
  const [f, setF] = useState({
    bank: initial?.bank ?? "",
    name: initial?.name ?? "",
    color: initial?.color ?? CARD_COLORS[0],
    network: initial?.network ?? "mastercard",
    last4: initial?.last4 ?? "",
    closingDay: initial?.closingDay ?? 28,
    dueDay: initial?.dueDay ?? 5,
    limit: initial?.limit ?? 0,
    ownerId: initial?.ownerId ?? viewerId,
    housing: initial?.housing ?? false,
    archived: initial?.archived ?? false,
  });
  const { busy, error, run } = useSubmit(onClose);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const catalogBank = findBank(bankId);
  const version = catalogBank?.designs.find((v) => v.id === versionId) ?? catalogBank?.designs[0];
  const data = catalogBank && version ? { ...f, bank: catalogBank.name, color: version.dot, design: designKey(catalogBank.id, version.id) } : { ...f, design: "" };

  function pickBank(id: string) {
    setBankId(id);
    const b = findBank(id);
    if (b) setVersionId(b.designs[0].id);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (editing) run("PATCH", `/api/cards/${initial!.id}`, data, "Cartão atualizado");
    else run("POST", "/api/cards", data, "Cartão adicionado");
  }

  return (
    <Modal
      title={editing ? "Editar cartão" : "Novo cartão"}
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          onClose={onClose}
          onDelete={editing ? () => confirm("Excluir o cartão e todas as compras dele?") && run("DELETE", `/api/cards/${initial!.id}`, undefined, "Cartão excluído") : undefined}
        />
      }
    >
      <form id="nc-form" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <div className="card-preview">
          <CreditCard c={{ ...data, bank: data.bank || "Seu banco" }} />
        </div>
        <div className="field-row">
          <Field label="Banco">
            <select className="input" autoFocus value={bankId} onChange={(e) => pickBank(e.target.value)}>
              {CARD_BANKS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
              <option value="">Outro banco</option>
            </select>
          </Field>
          {catalogBank ? (
            <Field label="Nome do cartão">
              <input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Cartão da casa" maxLength={40} />
            </Field>
          ) : (
            <Field label="Nome do banco">
              <input className="input" value={f.bank} onChange={(e) => set("bank", e.target.value)} placeholder="Ex.: Sicredi" required maxLength={40} />
            </Field>
          )}
        </div>
        {catalogBank ? (
          <div className="field">
            <span>Versão do cartão</span>
            <div className="versions" role="group" aria-label="Versão do cartão">
              {catalogBank.designs.map((v) => (
                <button type="button" key={v.id} className={`version-opt${v.id === version?.id ? " on" : ""}`} aria-pressed={v.id === version?.id} onClick={() => setVersionId(v.id)}>
                  <i style={{ background: v.bg }} />
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <Field label="Nome do cartão">
              <input className="input" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Cartão da casa" maxLength={40} />
            </Field>
            <Field label="Cor">
              <div className="colors">
                {CARD_COLORS.map((c) => (
                  <button type="button" key={c} className={f.color === c ? "on" : ""} style={{ background: c }} onClick={() => set("color", c)} aria-label={`Cor ${c}`} />
                ))}
              </div>
            </Field>
          </>
        )}
        <div className="field-row">
          <Field label="Bandeira">
            <select className="input" value={f.network} onChange={(e) => set("network", e.target.value)}>
              {CARD_NETWORKS.map((n) => (
                <option key={n} value={n}>
                  {NETWORK_LABELS[n]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Final do cartão" hint="Opcional: os 4 últimos dígitos">
            <input className="input" inputMode="numeric" value={f.last4} onChange={(e) => set("last4", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="1234" pattern="\d{4}" maxLength={4} />
          </Field>
        </div>
        <div className="field-row">
          <Field label="Dia do fechamento">
            <input className="input" type="number" min={1} max={31} value={f.closingDay} onChange={(e) => set("closingDay", Number(e.target.value))} />
          </Field>
          <Field label="Dia do vencimento">
            <input className="input" type="number" min={1} max={31} value={f.dueDay} onChange={(e) => set("dueDay", Number(e.target.value))} />
          </Field>
        </div>
        <div className="field-row">
          <Field label="Limite total">
            <MoneyInput value={f.limit} onChange={(v) => set("limit", v)} />
          </Field>
          <Field label="Titular">
            <select className="input" value={f.ownerId} onChange={(e) => set("ownerId", e.target.value)}>
              {people.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.userId === viewerId ? `${p.name} (você)` : p.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {people.length > 1 && (
          <Switch checked={f.housing} onChange={(v) => set("housing", v)} label="Cartão da casa" hint="Compras compartilhadas dele contam no custo de moradia" />
        )}
        {editing && <Switch checked={f.archived} onChange={(v) => set("archived", v)} label="Arquivar cartão" hint="Some do painel, mas mantém o histórico" />}
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- Alerta de gasto futuro

function AlertForm({ initial, onClose }: { initial?: Partial<AlertData>; onClose: () => void }) {
  const editing = Boolean(initial?.id);
  const [f, setF] = useState({
    message: initial?.message ?? "",
    amount: initial?.amount ?? 0,
    dueDate: initial?.dueDate ?? "",
    resolved: initial?.resolved ?? false,
  });
  const { busy, error, run } = useSubmit(onClose);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const data = { ...f, dueDate: f.dueDate || null };
    if (editing) run("PATCH", `/api/alerts/${initial!.id}`, data, "Alerta atualizado");
    else run("POST", "/api/alerts", data, "Alerta criado");
  }

  return (
    <Modal
      title={editing ? "Editar alerta" : "Novo alerta"}
      onClose={onClose}
      footer={
        <Footer
          busy={busy}
          onClose={onClose}
          onDelete={editing ? () => confirm("Excluir este alerta?") && run("DELETE", `/api/alerts/${initial!.id}`, undefined, "Alerta excluído") : undefined}
        />
      }
    >
      <form id="nc-form" className="modal-body" onSubmit={submit}>
        {error && <div className="error">{error}</div>}
        <p className="label" style={{ margin: 0 }}>
          Um lembrete de gasto que vem por aí. Aparece no sino de avisos e não entra em nenhuma conta nem no saldo.
        </p>
        <Field label="Mensagem">
          <input
            className="input"
            autoFocus
            value={f.message}
            onChange={(e) => set("message", e.target.value)}
            placeholder="Ex.: Renovar o seguro do carro"
            required
            maxLength={200}
          />
        </Field>
        <div className="field-row">
          <Field label="Valor">
            <MoneyInput value={f.amount} onChange={(v) => set("amount", v)} />
          </Field>
          <Field label="Data limite" hint="Opcional. Depois dela o alerta fica como vencido.">
            <input className="input" type="date" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
          </Field>
        </div>
        {editing && <Switch checked={f.resolved} onChange={(v) => set("resolved", v)} label="Resolvido" hint="Sai dos avisos do sino" />}
      </form>
    </Modal>
  );
}

export function FormHost({ req, onClose }: { req: FormRequest; onClose: () => void }) {
  switch (req.type) {
    case "bill":
      return <BillForm initial={req.initial} onClose={onClose} />;
    case "purchase":
      return <PurchaseForm initial={req.initial} onClose={onClose} />;
    case "income":
      return <IncomeForm initial={req.initial} onClose={onClose} />;
    case "card":
      return <CardForm initial={req.initial} onClose={onClose} />;
    case "alert":
      return <AlertForm initial={req.initial} onClose={onClose} />;
    case "termination":
      return <TerminationForm income={req.income} onClose={onClose} />;
  }
}
