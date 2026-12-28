// Resumo do PDF de uma pessoa: quanto ela deve e quanto já pagou. Regras puras, valores em centavos.
import { brl } from "./money.ts";

export interface PdfTotal {
  label: string;
  value: string;
  /** "paid": valor já pago, em verde no PDF */
  tone?: "paid";
}

/** O que sobra depois de abater o que já foi pago. Pagou a mais: vira crédito da pessoa. */
export function remaining(owed: number, paid: number): { label: string; amount: number } {
  const left = owed - paid;
  return left < 0 ? { label: "Crédito", amount: -left } : { label: "Falta pagar", amount: left };
}

/** Linhas de resumo do PDF. Sem valor pago, só o total da fatura e o que a pessoa deve. */
export function personTotals(name: string, invoice: number, owed: number, paid: number): PdfTotal[] {
  const totals: PdfTotal[] = [
    { label: "Total na fatura", value: brl(invoice) },
    { label: `${name} deve`, value: brl(owed) },
  ];
  if (paid <= 0) return totals;
  const left = remaining(owed, paid);
  return [...totals, { label: "Já pago", value: `-${brl(paid)}`, tone: "paid" }, { label: left.label, value: brl(left.amount) }];
}
