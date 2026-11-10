// Índice de mês: ano * 12 + (mês - 1)
export const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
export const MONTHS_SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function toMonth(year: number, month1: number): number {
  return year * 12 + (month1 - 1);
}
export function monthYear(m: number): number {
  return Math.floor(m / 12);
}
export function monthNum(m: number): number {
  return (m % 12) + 1;
}
export function currentMonth(d = new Date()): number {
  return toMonth(d.getFullYear(), d.getMonth() + 1);
}
/** "2026-12" */
export function monthKey(m: number): string {
  return `${monthYear(m)}-${String(monthNum(m)).padStart(2, "0")}`;
}
export function parseMonthKey(s: string | null | undefined): number | null {
  if (!s) return null;
  const r = /^(\d{4})-(\d{2})$/.exec(s);
  if (!r) return null;
  const mm = Number(r[2]);
  if (mm < 1 || mm > 12) return null;
  return toMonth(Number(r[1]), mm);
}
export function monthLabel(m: number): string {
  return `${MONTHS[m % 12]} ${monthYear(m)}`;
}
/** "Jan 27" */
export function monthShortLabel(m: number): string {
  return `${MONTHS_SHORT[m % 12]} ${String(monthYear(m)).slice(2)}`;
}
export function daysInMonth(m: number): number {
  return new Date(monthYear(m), monthNum(m), 0).getDate();
}
/** Data do dia `day` no mês `m`, ajustado para o último dia do mês quando necessário. */
export function dateInMonth(m: number, day: number): Date {
  return new Date(monthYear(m), monthNum(m) - 1, Math.min(day, daysInMonth(m)));
}
export function isActive(m: number, start: number, end: number | null | undefined): boolean {
  return m >= start && (end == null || m <= end);
}
