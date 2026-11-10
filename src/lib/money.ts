const fmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 123456 -> "1.234,56" */
export function money(cents: number): string {
  return fmt.format(cents / 100);
}
/** 123456 -> "R$ 1.234,56" */
export function brl(cents: number): string {
  return `R$ ${money(cents)}`;
}
/** Divide em parte inteira e centavos: ["5.304", "28"] */
export function splitMoney(cents: number): [string, string] {
  const s = money(Math.abs(cents));
  const [i, d] = s.split(",");
  return [(cents < 0 ? "-" : "") + i, d];
}
/** "1.234,56" | "1234.56" | "1234" -> centavos */
export function parseMoney(input: string | number): number {
  if (typeof input === "number") return Math.round(input * 100);
  let s = input.trim().replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
export function centsToInput(cents: number): string {
  return money(cents);
}
export function pct(n: number, digits = 0): string {
  return `${n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
}
