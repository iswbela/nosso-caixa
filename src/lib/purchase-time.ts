// Horário das compras do cartão, sempre no fuso de Brasília.
//
// Fatura importada e chat com data trazem só o dia: essas compras ficam ao meio-dia UTC (ver `dayToDate`),
// que aqui significa "sem horário". As lançadas na hora (formulário, chat sem data ou "hoje") e as do
// Open Finance que vêm com hora guardam o momento real.

const TZ = "America/Sao_Paulo";
const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const timeFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Dia (AAAA-MM-DD) em Brasília. */
export const brDay = (d: Date) => dayFmt.format(d);

/** A data guarda só o dia (meio-dia UTC em ponto), sem horário de verdade? */
export const isDayOnly = (d: Date) => d.getUTCHours() === 12 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;

/** "14:32" em Brasília, ou null quando a compra só tem o dia. */
export function purchaseTime(d: Date | null | undefined): string | null {
  if (!d || isDayOnly(d)) return null;
  return timeFmt.format(d);
}

/**
 * Horário real de um ISO da Pluggy, se houver. Os bancos que só mandam o dia usam meia-noite
 * (UTC ou Brasília) ou meio-dia UTC: nesses casos não há horário. `day` é o dia já decidido
 * da compra: se o horário cair em outro dia, ele não vale para esta compra.
 */
export function realInstant(iso: string | null | undefined, day: string): Date | null {
  if (!iso || !iso.includes("T")) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const utc = d.getUTCHours() * 60 + d.getUTCMinutes();
  const exact = d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
  const br = timeFmt.format(d);
  if (exact && (utc === 0 || utc === 12 * 60 || br === "00:00")) return null;
  return brDay(d) === day ? d : null;
}
