// Regras do Open Finance (Pluggy) sem dependência do banco de dados nem da rede:
// converte transações de cartão em compras do app e concilia as provisórias com a fatura importada.
//
// Convenção da Pluggy para cartão de crédito: valor positivo = gasto; negativo = pagamento/estorno.

import { invoiceMonthFor } from "./finance.ts";
import { cleanTitle } from "./statement.ts";
import { realInstant } from "./purchase-time.ts";

/** Campos usados de uma transação da Pluggy (GET /transactions). */
export interface PluggyTransaction {
  id: string;
  description: string;
  descriptionRaw?: string | null;
  /** Em reais (ex.: 19.9). */
  amount: number;
  /** ISO 8601. */
  date: string;
  type?: "DEBIT" | "CREDIT";
  status?: "PENDING" | "POSTED";
  /** Id estável na instituição (só Open Finance). O `id` da Pluggy muda se a transação for corrigida. */
  providerId?: string | null;
  creditCardMetadata?: {
    installmentNumber?: number | null;
    totalInstallments?: number | null;
    purchaseDate?: string | null;
  } | null;
  merchant?: { name?: string | null; businessName?: string | null } | null;
}

export interface PurchaseDraft {
  externalId: string;
  description: string;
  /** Valor total da compra (parcela × número de parcelas), em centavos. */
  amount: number;
  installments: number;
  firstMonth: number;
  /** "AAAA-MM-DD" */
  date: string;
  /** Momento exato (ISO), quando o banco manda o horário da compra. */
  at?: string;
}

export type Skip = { skip: string };

/** Chave usada para não trazer a mesma compra duas vezes. */
export function externalIdOf(t: Pick<PluggyTransaction, "id" | "providerId">): string {
  return t.providerId ? `p:${t.providerId}` : `t:${t.id}`;
}

/** "2026-11-08T03:00:00.000Z" -> "2026-11-08" (no fuso de São Paulo, como aparece na fatura). */
export function isoDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Data inválida: ${iso}`);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/**
 * Transforma uma transação de cartão em compra do app.
 * Parcelas: só a 1ª vira compra (com o total), as seguintes já aparecem sozinhas nas próximas faturas.
 */
export function toPurchase(card: { closingDay: number; dueDay: number }, t: PluggyTransaction): PurchaseDraft | Skip {
  const cents = Math.round(t.amount * 100);
  if (cents <= 0 || t.type === "CREDIT") return { skip: "Pagamento ou estorno" };
  const meta = t.creditCardMetadata ?? {};
  const installment = meta.installmentNumber && meta.installmentNumber > 0 ? meta.installmentNumber : 1;
  const installments = meta.totalInstallments && meta.totalInstallments >= installment ? Math.min(meta.totalInstallments, 72) : 1;
  if (installment > 1) return { skip: "Parcela seguinte de uma compra parcelada" };

  const date = isoDay(meta.purchaseDate || t.date);
  const at = realInstant(meta.purchaseDate, date) ?? realInstant(t.date, date);
  const name = t.merchant?.name || t.description || t.descriptionRaw || "Compra no cartão";
  // a Pluggy manda "Loja 1/4" (sem o traço da fatura): o número da parcela já veio nos metadados
  const cleaned = cleanTitle(name.replace(/\s*-?\s*(?:parcela\s*)?\d{1,2}\s*\/\s*\d{1,2}\s*$/i, "") || name);
  return {
    externalId: externalIdOf(t),
    description: cleaned.description,
    amount: cents * installments,
    installments,
    firstMonth: invoiceMonthFor(card, date),
    date,
    ...(at ? { at: at.toISOString() } : {}),
  };
}

/** Assinatura do cartão (compra recorrente): cobra `amount` todo mês de `firstMonth` até `endMonth`. */
export interface SubscriptionIn {
  amount: number;
  firstMonth: number;
  endMonth: number | null;
}

/**
 * A cobrança mensal de uma assinatura já cadastrada no cartão: não vira compra nova,
 * porque a assinatura já soma na fatura daquele mês.
 */
export function isSubscriptionCharge(d: Pick<PurchaseDraft, "amount" | "installments" | "firstMonth">, subs: SubscriptionIn[]): boolean {
  if (d.installments !== 1) return false;
  return subs.some((s) => s.amount === d.amount && s.firstMonth <= d.firstMonth && (s.endMonth === null || s.endMonth >= d.firstMonth));
}

// ---------------------------------------------------------------- conciliação com a fatura importada

export interface ProvisionalIn {
  id: string;
  amount: number;
  installments: number;
  firstMonth: number;
  /** "AAAA-MM-DD" */
  date: string;
}

export interface ImportedIn {
  amount: number;
  installments: number;
  firstMonth: number;
  date: string;
}

const DAY = 86400000;
const dayMs = (d: string) => Date.parse(`${d}T12:00:00Z`);

/**
 * Para cada linha da fatura, a compra provisória que ela substitui (ou null).
 * Casa por valor total e número de parcelas; à vista, em até 3 dias de diferença
 * (o banco às vezes lança no dia seguinte); parcelada, na mesma fatura da 1ª parcela.
 * Cada provisória cobre no máximo uma linha, e a mais próxima na data ganha.
 */
export function matchProvisional(rows: ImportedIn[], provisional: ProvisionalIn[]): (string | null)[] {
  const taken = new Set<string>();
  return rows.map((r) => {
    let best: ProvisionalIn | null = null;
    let bestDist = Infinity;
    for (const p of provisional) {
      if (taken.has(p.id) || p.amount !== r.amount || p.installments !== r.installments) continue;
      const dist = Math.abs(dayMs(p.date) - dayMs(r.date));
      const ok = r.installments > 1 ? p.firstMonth === r.firstMonth || dist <= 3 * DAY : dist <= 3 * DAY;
      if (ok && dist < bestDist) {
        best = p;
        bestDist = dist;
      }
    }
    if (best) taken.add(best.id);
    return best?.id ?? null;
  });
}
