// Leitura de faturas exportadas pelo banco (CSV ou OFX), pensada para a fatura do cartão Nubank,
// mas tolerante a outros bancos. Sem dependências do banco de dados ou do React.
//
// Convenção de saída: `amount` em centavos, positivo = gasto, negativo = crédito (pagamento/estorno).

import { formatDescription } from "./quick-entry.ts";
import { daysInMonth, toMonth } from "./month.ts";

export interface StatementLine {
  /** "AAAA-MM-DD" */
  date: string;
  title: string;
  amount: number;
}

export interface StatementRow {
  date: string;
  /** Descrição já limpa (sem "Parcela 2/6"), editável pela pessoa antes de importar. */
  description: string;
  /** Texto original da fatura. */
  original: string;
  /** Valor desta parcela (ou da compra à vista), em centavos. */
  amount: number;
  /** Número da parcela nesta fatura (1 = primeira ou à vista). */
  installment: number;
  installments: number;
}

export interface IgnoredLine {
  date: string;
  original: string;
  amount: number;
  reason: string;
}

export interface ParsedStatement {
  format: "csv" | "ofx";
  rows: StatementRow[];
  ignored: IgnoredLine[];
}

export class StatementError extends Error {}

// ---------------------------------------------------------------- arquivo -> texto

/** Decodifica o arquivo: UTF-8 quando válido; senão Windows-1252 (padrão dos OFX brasileiros). */
export function decodeStatement(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

// ---------------------------------------------------------------- valores e datas

/** "19,43" | "- 5.119,51" | "-19.43" | "1,234.56" -> centavos (com sinal) */
export function parseAmount(raw: string): number {
  let s = raw.replace(/\s|R\$/gi, "");
  const neg = /^-|^\(.*\)$|-$/.test(s);
  s = s.replace(/[-+()]/g, "");
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", "."); // 1.234,56
  else if (lastDot > lastComma && lastComma >= 0) s = s.replace(/,/g, ""); // 1,234.56
  else if (lastDot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); // 5.119
  const n = Number(s);
  if (!s || !Number.isFinite(n)) throw new StatementError(`Valor inválido: "${raw.trim()}"`);
  const cents = Math.round(n * 100);
  return neg ? -cents : cents;
}

/** "2026-11-10" | "10/11/2026" | "10/11/26" | "20261110..." -> "2026-11-10" */
export function parseDate(raw: string): string {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let r: RegExpExecArray | null;
  if ((r = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s))) {
    [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])];
    if (y < 100) y += 2000;
  } else if ((r = /^(\d{4})(\d{2})(\d{2})/.exec(s))) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else throw new StatementError(`Data inválida: "${s}"`);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(toMonth(y, m))) throw new StatementError(`Data inválida: "${s}"`);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- CSV

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const headerKey = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

export function parseCsv(text: string): StatementLine[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) throw new StatementError("A planilha está vazia.");
  const first = lines[0];
  const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
  const header = splitCsvLine(first, sep).map(headerKey);
  const find = (...names: string[]) => header.findIndex((h) => names.some((n) => h === n || h.startsWith(n)));
  const iDate = find("date", "data");
  const iTitle = find("title", "descricao", "description", "estabelecimento", "lancamento", "historico");
  const iAmount = find("amount", "valor");
  if (iDate < 0 || iTitle < 0 || iAmount < 0) {
    throw new StatementError("Não reconheci as colunas da planilha. Ela precisa ter data, descrição e valor (como a exportação da fatura da Nubank).");
  }
  // Extrato de conta (tem "Identificador") usa sinal invertido: saída é negativa.
  const flip = header.some((h) => h.startsWith("identificador"));

  const out: StatementLine[] = [];
  for (let n = 1; n < lines.length; n++) {
    const cols = splitCsvLine(lines[n], sep);
    if (cols.length <= Math.max(iDate, iTitle, iAmount)) continue;
    try {
      const amount = parseAmount(cols[iAmount]);
      out.push({ date: parseDate(cols[iDate]), title: cols[iTitle], amount: flip ? -amount : amount });
    } catch (e) {
      throw new StatementError(`Linha ${n + 1}: ${(e as Error).message}`);
    }
  }
  return out;
}

// ---------------------------------------------------------------- OFX

function ofxField(block: string, tag: string): string | null {
  const r = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block);
  return r ? r[1].trim() : null;
}

export function parseOfx(text: string): StatementLine[] {
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  if (blocks.length === 0) throw new StatementError("Não encontrei lançamentos no arquivo OFX.");
  return blocks.map((b, i) => {
    const date = ofxField(b, "DTPOSTED");
    const amt = ofxField(b, "TRNAMT");
    const title = ofxField(b, "MEMO") || ofxField(b, "NAME") || "";
    if (!date || !amt) throw new StatementError(`Lançamento ${i + 1} do OFX está incompleto.`);
    // No OFX, débito vem negativo. Na nossa convenção, gasto é positivo.
    return { date: parseDate(date), title, amount: -parseAmount(amt) };
  });
}

// ---------------------------------------------------------------- limpeza

const INSTALLMENT_RE = /\s*-\s*(?:parcela\s*)?(\d{1,2})\s*\/\s*(\d{1,2})\s*$/i;
// Prefixos de maquininha/gateway: "Ifd*", "Mp *", "Ec *", "Dl*", "Pg *"...
const GATEWAY_RE = /^([a-z]{2,3})\s?\*\s*/i;
const GATEWAY_NAMES: Record<string, string> = { ifd: "iFood · " };

/** "Ifd*Padaria Sol - Parcela 2/6" -> { description: "iFood · Padaria Sol", installment: 2, installments: 6 } */
export function cleanTitle(title: string): { description: string; installment: number; installments: number } {
  let t = title.replace(/\s+/g, " ").trim();
  let installment = 1;
  let installments = 1;
  const r = INSTALLMENT_RE.exec(t);
  if (r) {
    const k = Number(r[1]);
    const n = Number(r[2]);
    if (k >= 1 && n >= 1 && k <= n && n <= 72) {
      installment = k;
      installments = n;
      t = t.slice(0, r.index).trim();
    }
  }
  const g = GATEWAY_RE.exec(t);
  if (g && t.length > g[0].length) t = (GATEWAY_NAMES[g[1].toLowerCase()] ?? "") + t.slice(g[0].length);
  t = t.replace(/\s+-\s*$/, "").replace(/\s*,\s*/g, " ").trim();
  return { description: (formatDescription(t) || title.trim()).slice(0, 120), installment, installments };
}

const PAYMENT_RE = /^(pagamento|pgto)\b|pagamento recebido|pagamento de fatura/i;

/** Transforma as linhas lidas em compras importáveis, separando pagamentos e estornos. */
export function buildStatement(lines: StatementLine[], format: "csv" | "ofx"): ParsedStatement {
  const ignored: IgnoredLine[] = [];
  const debits = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.amount > 0);
  const cancelled = new Set<number>();

  for (const l of lines) {
    if (l.amount === 0) continue;
    if (l.amount > 0) continue;
    if (PAYMENT_RE.test(l.title.trim())) {
      ignored.push({ date: l.date, original: l.title, amount: l.amount, reason: "Pagamento da fatura" });
      continue;
    }
    // estorno: anula o gasto de mesmo nome e valor
    const match = debits.find(({ l: d, i }) => !cancelled.has(i) && d.amount === -l.amount && d.title.trim() === l.title.trim());
    if (match) {
      cancelled.add(match.i);
      ignored.push({ date: match.l.date, original: match.l.title, amount: match.l.amount, reason: "Estornado" });
      ignored.push({ date: l.date, original: l.title, amount: l.amount, reason: "Estorno" });
    } else {
      ignored.push({ date: l.date, original: l.title, amount: l.amount, reason: "Crédito na fatura" });
    }
  }

  const rows: StatementRow[] = debits
    .filter(({ i }) => !cancelled.has(i))
    .map(({ l }) => ({ date: l.date, original: l.title, amount: l.amount, ...cleanTitle(l.title) }));

  return { format, rows, ignored };
}

/** Lê o conteúdo do arquivo (CSV ou OFX, detectado pelo conteúdo). */
export function parseStatement(text: string): ParsedStatement {
  const isOfx = /<OFX>|<STMTTRN>/i.test(text) || /^\s*OFXHEADER/i.test(text);
  const lines = isOfx ? parseOfx(text) : parseCsv(text);
  const parsed = buildStatement(lines, isOfx ? "ofx" : "csv");
  if (parsed.rows.length === 0) throw new StatementError("Não encontrei nenhum gasto para importar nesse arquivo.");
  return parsed;
}
