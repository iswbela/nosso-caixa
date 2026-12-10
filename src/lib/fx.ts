// Câmbio: conversão de moeda estrangeira para real. Regras puras (sem banco nem rede), valores em centavos.

export const CURRENCIES = ["BRL", "EUR", "USD", "GBP", "CAD", "AUD"] as const;
export type Currency = (typeof CURRENCIES)[number];
/** Moedas que precisam de cotação. */
export const FOREIGN = CURRENCIES.filter((c) => c !== "BRL") as Exclude<Currency, "BRL">[];

export const CURRENCY_SYMBOL: Record<Currency, string> = { BRL: "R$", EUR: "€", USD: "US$", GBP: "£", CAD: "C$", AUD: "A$" };
export const CURRENCY_LABEL: Record<Currency, string> = {
  BRL: "Real",
  EUR: "Euro",
  USD: "Dólar americano",
  GBP: "Libra esterlina",
  CAD: "Dólar canadense",
  AUD: "Dólar australiano",
};

/** Quantos reais vale 1 unidade de cada moeda. */
export type FxRates = Partial<Record<Currency, number>>;

export interface Fx {
  rates: FxRates;
  /** quando a cotação foi buscada (ISO); null = nunca */
  at: string | null;
  /** a busca de hoje falhou: são as últimas cotações guardadas */
  stale: boolean;
}

/**
 * Reais por 1 unidade de `cur`, já com a margem (IOF, spread do banco ou da agência) em centésimos
 * de ponto percentual: 350 = 3,5%. `null` quando não há cotação.
 */
export function rateOf(rates: FxRates, cur: Currency, marginBps = 0): number | null {
  if (cur === "BRL") return 1;
  const r = rates[cur];
  if (!r || !Number.isFinite(r) || r <= 0) return null;
  return r * (1 + marginBps / 10_000);
}

/** Centavos em `cur` -> centavos de real. `null` quando não há cotação. */
export function toBRL(cents: number, cur: Currency, rates: FxRates, marginBps = 0): number | null {
  const r = rateOf(rates, cur, marginBps);
  return r == null ? null : Math.round(cents * r);
}

const fmt2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt4 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

/** 123456, "EUR" -> "€ 1.234,56" */
export function fmtCur(cents: number, cur: Currency): string {
  return `${cents < 0 ? "− " : ""}${CURRENCY_SYMBOL[cur]} ${fmt2.format(Math.abs(cents) / 100)}`;
}
/** 6.1937 -> "R$ 6,1937" */
export function fmtRate(rate: number): string {
  return `R$ ${fmt4.format(rate)}`;
}
/** 350 -> "3,5%" */
export function fmtBps(bps: number): string {
  return `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

/** Lê a resposta da AwesomeAPI (`{ EURBRL: { ask: "6.19" } }`): vale o preço de venda, que é o que se paga. */
export function parseAwesome(json: unknown): FxRates {
  const out: FxRates = {};
  if (!json || typeof json !== "object") return out;
  for (const c of FOREIGN) {
    const row = (json as Record<string, { ask?: string; bid?: string } | undefined>)[`${c}BRL`];
    const v = Number(row?.ask ?? row?.bid);
    if (Number.isFinite(v) && v > 0) out[c] = v;
  }
  return out;
}

/** Lê a resposta da Frankfurter com base em real (`{ rates: { EUR: 0.16 } }`) e inverte. */
export function parseFrankfurter(json: unknown): FxRates {
  const out: FxRates = {};
  const rates = (json as { rates?: Record<string, number> } | null)?.rates;
  if (!rates || typeof rates !== "object") return out;
  for (const c of FOREIGN) {
    const v = Number(rates[c]);
    if (Number.isFinite(v) && v > 0) out[c] = 1 / v;
  }
  return out;
}
