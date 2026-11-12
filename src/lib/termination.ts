// Demissão: estimativa das verbas da rescisão e de quando cada uma entra nas contas.
// Regras puras (sem banco). Valores em centavos, brutos: são uma estimativa que a pessoa
// confere e corrige pelo termo de rescisão (TRCT), pelo app do FGTS e pelo do seguro-desemprego.
import { toMonth } from "./month.ts";

export type TerminationKindT = "SEM_JUSTA_CAUSA" | "ACORDO" | "PEDIDO" | "JUSTA_CAUSA";

export const TERMINATION_KINDS: { k: TerminationKindT; t: string; d: string }[] = [
  { k: "SEM_JUSTA_CAUSA", t: "Demitido sem justa causa", d: "Aviso prévio, férias, 13º, FGTS com multa de 40% e seguro-desemprego" },
  { k: "ACORDO", t: "Acordo com a empresa", d: "Metade do aviso, multa de 20% e saque de 80% do FGTS. Sem seguro-desemprego" },
  { k: "PEDIDO", t: "Pediu demissão", d: "Saldo de salário, férias e 13º proporcional. Sem FGTS nem seguro" },
  { k: "JUSTA_CAUSA", t: "Demitido por justa causa", d: "Só o saldo de salário e as férias vencidas" },
];

export const TERMINATION_LABEL: Record<TerminationKindT, string> = Object.fromEntries(
  TERMINATION_KINDS.map((k) => [k.k, k.t]),
) as Record<TerminationKindT, string>;

export interface TerminationInput {
  kind: TerminationKindT;
  /** "AAAA-MM-DD" */
  admission: string;
  /** Último dia de trabalho, "AAAA-MM-DD" */
  termination: string;
  /** Salário bruto mensal */
  salary: number;
  /** Aviso prévio indenizado (true) ou trabalhado (false). Só vale para sem justa causa e acordo. */
  noticePaid: boolean;
  /** Tem um período de férias vencido e não tirado */
  vestedVacation: boolean;
  /** Saldo do FGTS na conta da empresa; null = estimar pelo salário e tempo de casa */
  fgtsBalance: number | null;
  /** Aderiu ao saque-aniversário: não saca o saldo, só recebe a multa */
  fgtsAnniversary: boolean;
  /** Vai pedir o seguro-desemprego */
  unemployment: boolean;
  /** Quantas vezes já recebeu o seguro antes (0, 1 ou 2+) */
  priorClaims: number;
  /** 13º do ano da demissão que a renda cadastrada já conta (para não somar duas vezes) */
  thirteenthCounted?: number;
}

export interface TerminationItem {
  key: string;
  description: string;
  amount: number;
  /** Mês do app em que entra (os meses do app ficam um à frente do recebimento) */
  startMonth: number;
  endMonth: number;
  note: string;
}

export interface TerminationEstimate {
  items: TerminationItem[];
  /** Último mês do app em que o salário ainda entra */
  lastSalaryMonth: number;
  noticeDays: number;
  /** Data usada para 13º e férias (com o aviso indenizado projetado) */
  projectedEnd: string;
}

// ---------------------------------------------------------------- datas

interface Ymd {
  y: number;
  m: number; // 1-12
  d: number;
}

export function parseDate(s: string): Ymd {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!r) throw new Error(`Data inválida: ${s}`);
  return { y: Number(r[1]), m: Number(r[2]), d: Number(r[3]) };
}
const toUtc = (a: Ymd) => Date.UTC(a.y, a.m - 1, a.d);
const fromUtc = (t: number): Ymd => {
  const x = new Date(t);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
};
export function addDays(a: Ymd, n: number): Ymd {
  return fromUtc(toUtc(a) + n * 86400000);
}
const fmt = (a: Ymd) => `${a.y}-${String(a.m).padStart(2, "0")}-${String(a.d).padStart(2, "0")}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Mês do app em que entra um valor recebido na data `a` (um mês à frente, como as faturas). */
export const appMonthOf = (a: Ymd) => toMonth(a.y, a.m) + 1;

/** Anos completos entre a admissão e a data. */
export function fullYears(adm: Ymd, end: Ymd): number {
  let y = end.y - adm.y;
  if (end.m < adm.m || (end.m === adm.m && end.d < adm.d)) y--;
  return Math.max(0, y);
}

/** Meses de contrato contando a fração de 15 dias ou mais como mês cheio (regra dos avos). */
export function monthsBetween(from: Ymd, end: Ymd): number {
  // conta até o dia seguinte ao último trabalhado, para incluir esse dia
  const after = toUtc(addDays(end, 1));
  const plus = (k: number) => {
    const y = from.y + Math.floor((from.m - 1 + k) / 12);
    const m = ((from.m - 1 + k) % 12) + 1;
    return Date.UTC(y, m - 1, Math.min(from.d, lastDay(y, m)));
  };
  let k = 0;
  while (plus(k + 1) <= after) k++;
  const rest = Math.round((after - plus(k)) / 86400000);
  return k + (rest >= 15 ? 1 : 0);
}

/** Dias de aviso prévio: 30 + 3 por ano completo, até 90 (Lei 12.506/2011). */
export function noticeDaysFor(adm: Ymd, end: Ymd): number {
  return Math.min(90, 30 + 3 * fullYears(adm, end));
}

/** Avos de 13º no ano da data final: meses com 15 dias ou mais de trabalho. */
export function thirteenthAvos(adm: Ymd, end: Ymd): number {
  const from = adm.y === end.y ? adm : { y: end.y, m: 1, d: 1 };
  let n = 0;
  for (let m = from.m; m <= end.m; m++) {
    const first = m === from.m ? from.d : 1;
    const last = m === end.m ? end.d : lastDay(end.y, m);
    if (last - first + 1 >= 15) n++;
  }
  return n;
}

/** Avos de férias proporcionais desde o último aniversário da admissão. */
export function vacationAvos(adm: Ymd, end: Ymd): number {
  const years = fullYears(adm, end);
  const since = { y: adm.y + years, m: adm.m, d: Math.min(adm.d, lastDay(adm.y + years, adm.m)) };
  return Math.min(12, monthsBetween(since, end));
}

// ---------------------------------------------------------------- seguro-desemprego

/** Tabela do seguro-desemprego vigente desde 11/01/2026 (MTE/CODEFAT). Atualizar todo janeiro. */
export const UNEMPLOYMENT_TABLE = {
  floor: 162100, // salário mínimo 2026
  band1: 222217, // até aqui: 80% da média
  band2: 370399, // até aqui: 1.777,74 + 50% do que passar da faixa 1
  ceiling: 251865,
};

export function unemploymentValue(avgSalary: number): number {
  const t = UNEMPLOYMENT_TABLE;
  let v: number;
  if (avgSalary <= t.band1) v = Math.round(avgSalary * 0.8);
  else if (avgSalary <= t.band2) v = Math.round(t.band1 * 0.8 + (avgSalary - t.band1) * 0.5);
  else v = t.ceiling;
  return Math.min(t.ceiling, Math.max(t.floor, v));
}

/**
 * Parcelas do seguro conforme os meses trabalhados nos últimos 36 meses e quantas vezes já pediu.
 * 0 = sem direito (carência não cumprida).
 */
export function unemploymentParcels(monthsWorked: number, priorClaims: number): number {
  const min = priorClaims <= 0 ? 12 : priorClaims === 1 ? 9 : 6;
  if (monthsWorked < min) return 0;
  if (monthsWorked >= 24) return 5;
  if (monthsWorked >= 12) return 4;
  return 3;
}

// ---------------------------------------------------------------- estimativa

const day = (salary: number, days: number) => Math.round((salary * days) / 30);
const avos = (salary: number, n: number) => Math.round((salary * n) / 12);

export function estimateTermination(i: TerminationInput): TerminationEstimate {
  const adm = parseDate(i.admission);
  const end = parseDate(i.termination);
  if (toUtc(end) < toUtc(adm)) throw new Error("A demissão não pode ser antes da admissão");

  const s = i.salary;
  const fired = i.kind === "SEM_JUSTA_CAUSA" || i.kind === "ACORDO";
  const noticeDays = noticeDaysFor(adm, end);
  const noticePaid = fired && i.noticePaid;
  const paidNotice = !noticePaid ? 0 : i.kind === "ACORDO" ? Math.floor(noticeDays / 2) : noticeDays;
  // o aviso indenizado conta como tempo de serviço para 13º e férias
  const projected = addDays(end, paidNotice);

  // a rescisão é paga em até 10 dias depois do último dia (CLT art. 477 §6º)
  const payDay = addDays(end, 10);
  const payMonth = appMonthOf(payDay);
  const items: TerminationItem[] = [];
  const add = (key: string, description: string, amount: number, note: string, start = payMonth, last = start) => {
    if (amount > 0) items.push({ key, description, amount, startMonth: start, endMonth: last, note });
  };

  add("saldo", "Saldo de salário", day(s, Math.min(30, end.d)), `${Math.min(30, end.d)} dias trabalhados no mês da saída`);
  if (paidNotice > 0) add("aviso", "Aviso prévio indenizado", day(s, paidNotice), `${paidNotice} dias`);

  if (i.kind !== "JUSTA_CAUSA") {
    const n13 = thirteenthAvos(adm, projected);
    const full13 = avos(s, n13);
    const counted = Math.min(full13, i.thirteenthCounted ?? 0);
    add("13", "13º proporcional", full13 - counted, `${n13}/12${counted > 0 ? `, menos o 13º que a renda já conta` : ""}`);
    const nv = vacationAvos(adm, projected);
    add("ferias", "Férias proporcionais + 1/3", Math.round((avos(s, nv) * 4) / 3), `${nv}/12`);
  }
  if (i.vestedVacation) add("vencidas", "Férias vencidas + 1/3", Math.round((s * 4) / 3), "Um período completo não tirado");

  if (fired) {
    const months = monthsBetween(adm, end);
    const balance = i.fgtsBalance ?? Math.round(s * 0.08 * months);
    const estimated = i.fgtsBalance == null ? " (saldo estimado em 8% do salário por mês; confira no app FGTS)" : "";
    const fine = i.kind === "ACORDO" ? 0.2 : 0.4;
    add("multa", `Multa de ${fine * 100}% do FGTS`, Math.round(balance * fine), `Sobre o saldo do FGTS${estimated}`);
    if (!i.fgtsAnniversary) {
      const share = i.kind === "ACORDO" ? 0.8 : 1;
      add("fgts", "Saque do FGTS", Math.round(balance * share), `${share * 100}% do saldo${estimated}`);
    }
  }

  if (i.kind === "SEM_JUSTA_CAUSA" && i.unemployment) {
    const parcels = unemploymentParcels(Math.min(36, monthsBetween(adm, end)), i.priorClaims);
    if (parcels > 0) {
      // pedido a partir do 7º dia; a 1ª parcela sai uns 30 dias depois do pedido
      const first = appMonthOf(addDays(end, 37));
      add("seguro", "Seguro-desemprego", unemploymentValue(s), `${parcels} parcelas mensais`, first, first + parcels - 1);
    }
  }

  return { items, lastSalaryMonth: appMonthOf(end), noticeDays, projectedEnd: fmt(projected) };
}
