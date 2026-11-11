// Interpreta frases livres do chat de lançamentos, ex.: "mcdonalds 47 hoje",
// "ontem uber 23,90", "mercado 10/11 R$ 180 em 3x". A ordem das palavras não importa:
// cada pedaço é reconhecido como data, valor, parcelas ou descrição.
// Sem dependências do banco ou do React (roda no navegador, com a data local da pessoa).

export interface QuickEntry {
  description: string;
  /** Valor total em centavos. */
  amount: number;
  /** "AAAA-MM-DD" */
  date: string;
  /** true quando a pessoa disse a data; false quando assumimos hoje. */
  dateGiven: boolean;
  installments: number;
  /** Dividido entre as pessoas do grupo ("dividido"). */
  shared: boolean;
  /** Pessoa cadastrada citada na frase ("mcdonalds 47 hj maria clara"). */
  contactId: string | null;
  /** Parte da pessoa dita na frase (50 ou 100); null = usar o padrão dela. */
  percent: number | null;
}

export interface QuickContact {
  id: string;
  name: string;
}
export interface QuickOptions {
  today?: Date;
  contacts?: QuickContact[];
}

export type QuickResult = { ok: true; entry: QuickEntry } | { ok: false; error: string };

export const QUICK_EXAMPLES = ["mcdonalds 47 hoje", "ontem uber 23,90", "mercado 10/11 R$ 182,40", "tênis 600 em 3x terça"];

const HELP = 'Tente algo como "mcdonalds 47 hoje" ou "mercado 10/11 182,40".';

const WEEKDAYS: Record<string, number> = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const RELATIVE: Record<string, number> = { hoje: 0, hj: 0, ontem: -1, anteontem: -2, amanha: 1 };
// Palavras que podem vir antes do nome da pessoa ("com maria", "da maria").
const BEFORE_NAME = new Set(["com", "c/", "e", "pra", "para", "da", "do", "de"]);
const SHARED_WORDS = new Set(["dividido", "dividida", "compartilhado", "compartilhada"]);
// Palavras que sobram nas pontas da descrição ("gastei 30 no mercado" -> "mercado").
const FILLERS = new Set([
  "no", "na", "nos", "nas", "em", "de", "do", "da", "dos", "das", "o", "a", "os", "as", "um", "uma", "com", "pra", "para", "e",
  "gastei", "paguei", "comprei", "gasto", "compra", "foi", "reais", "real", "r$", "dia", "valor", "-", ":",
]);
// Conectivos que ficam em minúsculas no meio do nome ("Pão de Queijo").
const LOWER = new Set(["de", "da", "do", "das", "dos", "e", "com", "em", "no", "na"]);

/** minúsculas, sem acentos e sem pontuação nas pontas */
function norm(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/^[.,;:!?()"']+|[.,;:!?()"']+$/g, "");
}

const pad = (n: number) => String(n).padStart(2, "0");
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function validDate(y: number, m: number, d: number): Date | null {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}

/** "47" | "47,90" | "47.90" | "1.234,56" | "R$47" -> centavos; `strong` = tem cara de dinheiro (R$ ou centavos). */
function readMoney(raw: string): { cents: number; strong: boolean } | null {
  let s = raw.toLowerCase().replace(/^\+/, "");
  let strong = false;
  if (s.startsWith("r$")) {
    s = s.slice(2);
    strong = true;
  }
  s = s.replace(/[.,;:!?]+$/, (m) => (/^[.,]\d/.test(m) ? m : "")); // tira pontuação final ("47,")
  let n: number;
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) {
    n = Number(s.replace(/\./g, "").replace(",", "."));
    strong = true;
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    n = Number(s);
    strong = true;
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    n = Number(s.replace(/\./g, ""));
  } else if (/^\d+$/.test(s)) {
    n = Number(s);
  } else return null;
  if (!Number.isFinite(n)) return null;
  return { cents: Math.round(n * 100), strong };
}

/** Deixa a descrição com cara de nome: "pão de queijo" -> "Pão de Queijo". */
export function formatDescription(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const isUpper = (w: string) => w === w.toUpperCase() && /[A-ZÀ-Ý]/.test(w);
  // Texto "gritado" (ex.: "FULANO DE TAL" na fatura): tem alguma palavra longa toda em maiúsculas.
  const shouting = words.some((w) => isUpper(w) && /[A-ZÀ-Ý]{4,}/.test(w));
  return words
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (i > 0 && LOWER.has(lower)) return lower;
      if (/^[A-ZÀ-Ý]$/.test(w)) return w; // iniciais soltas ("S A")
      // respeita maiúsculas de propósito (iFood, McDonald's, KFC), menos quando o texto todo está gritado
      if (w !== lower && !(shouting && isUpper(w))) return w;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

type ContactMatch = { id: string; start: number; len: number };

/**
 * Procura uma pessoa cadastrada entre as palavras que sobraram. Vale o nome completo
 * ou só o primeiro nome (quando ele não é ambíguo). Devolve o trecho a remover.
 */
function findContact(words: string[], contacts: QuickContact[]): ContactMatch | "ambiguous" | null {
  const keys = words.map(norm);
  const names = contacts
    .map((c) => ({ id: c.id, tokens: c.name.trim().split(/\s+/).map(norm).filter(Boolean) }))
    .filter((c) => c.tokens.length > 0);
  const firstCount = new Map<string, number>();
  for (const c of names) firstCount.set(c.tokens[0], (firstCount.get(c.tokens[0]) ?? 0) + 1);

  const matches: ContactMatch[] = [];
  const consider = (id: string, tokens: string[]) => {
    for (let i = 0; i + tokens.length <= keys.length; i++) {
      if (tokens.every((t, k) => keys[i + k] === t)) {
        matches.push({ id, start: i, len: tokens.length });
        return;
      }
    }
  };
  for (const c of names) {
    consider(c.id, c.tokens);
    if (c.tokens.length > 1 && c.tokens[0].length >= 3 && firstCount.get(c.tokens[0]) === 1) consider(c.id, [c.tokens[0]]);
  }
  if (matches.length === 0) return null;
  matches.sort((a, b) => b.len - a.len);
  const best = matches[0];
  if (matches.some((m) => m.id !== best.id && m.len === best.len)) return "ambiguous";
  return best;
}

export function parseQuickEntry(input: string, opts: QuickOptions | Date = {}): QuickResult {
  const { today = new Date(), contacts = [] }: QuickOptions = opts instanceof Date ? { today: opts } : opts;
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const raw = input.trim().split(/\s+/).filter(Boolean);
  if (raw.length === 0) return { ok: false, error: `Escreva o gasto. ${HELP}` };

  const keys = raw.map(norm);
  const used = new Array(raw.length).fill(false);
  let date: Date | null = null;
  let installments = 1;
  let shared = false;
  let percent: number | null = null;
  const money: { i: number; cents: number; strong: boolean }[] = [];

  const setDate = (d: Date, ...idx: number[]): QuickResult | null => {
    if (date) return { ok: false, error: `Encontrei mais de uma data na frase. Use só uma. ${HELP}` };
    date = d;
    idx.forEach((k) => (used[k] = true));
    return null;
  };

  for (let i = 0; i < raw.length; i++) {
    if (used[i]) continue;
    const k = keys[i];
    const next = keys[i + 1];
    let err: QuickResult | null = null;

    // hoje / ontem / anteontem / "antes de ontem"
    if (Object.hasOwn(RELATIVE, k)) {
      err = setDate(addDays(base, RELATIVE[k]), i);
    } else if (k === "antes" && next === "de" && keys[i + 2] === "ontem") {
      err = setDate(addDays(base, -2), i, i + 1, i + 2);
    }
    // dia da semana: "terça", "terça-feira", "terça feira", "sexta passada"
    else if (Object.hasOwn(WEEKDAYS, k.split("-")[0])) {
      const wd = WEEKDAYS[k.split("-")[0]];
      const idx = [i];
      let j = i + 1;
      if (keys[j] === "feira") idx.push(j++);
      if (keys[j] === "passada" || keys[j] === "passado") idx.push(j++);
      const back = (base.getDay() - wd + 7) % 7;
      err = setDate(addDays(base, -back), ...idx);
    }
    // "dia 10"
    else if (k === "dia" && next && /^\d{1,2}$/.test(next)) {
      const day = Number(next);
      let d = validDate(base.getFullYear(), base.getMonth() + 1, day);
      if (d && d > base) d = validDate(base.getFullYear(), base.getMonth(), day); // dia ainda não chegou: mês passado
      if (!d) return { ok: false, error: `Não existe o dia ${day} nesse mês. ${HELP}` };
      err = setDate(d, i, i + 1);
    }
    // 10/11, 10/11/26, 10-11-2026, 2026-11-10
    else if (/^\d{1,2}[/-]\d{1,2}([/-]\d{2}(\d{2})?)?$/.test(k) || /^\d{4}-\d{1,2}-\d{1,2}$/.test(k)) {
      const p = k.split(/[/-]/).map(Number);
      let [y, m, d] = p[0] > 31 ? [p[0], p[1], p[2]] : [p[2], p[1], p[0]];
      const explicitYear = y !== undefined;
      if (y === undefined) y = base.getFullYear();
      else if (y < 100) y += 2000;
      let dt = validDate(y, m, d);
      // sem ano e muito no futuro (ex.: "20/12" digitado em janeiro): é do ano passado
      if (dt && !explicitYear && dt.getTime() - base.getTime() > 60 * 86400000) dt = validDate(y - 1, m, d);
      if (!dt) return { ok: false, error: `Não entendi a data "${raw[i]}". Use dia/mês, como 10/11. ${HELP}` };
      err = setDate(dt, i);
    }
    // parcelas: "3x", "x3", "em 3 vezes", "3 parcelas"
    else if (/^\d{1,2}x$/.test(k) || /^x\d{1,2}$/.test(k)) {
      installments = Number(k.replace("x", ""));
      used[i] = true;
    } else if (/^\d{1,2}$/.test(k) && (next === "vezes" || next === "parcelas" || next === "x")) {
      installments = Number(k);
      used[i] = used[i + 1] = true;
    } else if (SHARED_WORDS.has(k)) {
      shared = true;
      used[i] = true;
    }
    // parte da pessoa: "100%", "50%", "metade", "meio a meio"
    else if (/^\d{1,3}%$/.test(k)) {
      const n = Number(k.slice(0, -1));
      if (n !== 50 && n !== 100) return { ok: false, error: "A divisão pode ser 50% (meio a meio) ou 100% (tudo da outra pessoa)." };
      percent = n;
      used[i] = true;
    } else if (k === "metade") {
      percent = 50;
      used[i] = true;
    } else if (k === "meio" && next === "a" && keys[i + 2] === "meio") {
      percent = 50;
      used[i] = used[i + 1] = used[i + 2] = true;
    } else if (k === "r$" && next) {
      const m = readMoney(next);
      if (m) {
        money.push({ i: i + 1, cents: m.cents, strong: true });
        used[i] = used[i + 1] = true;
      }
    } else {
      const m = readMoney(raw[i]);
      if (m) {
        const strong = m.strong || next === "reais" || next === "real";
        money.push({ i, cents: m.cents, strong });
        used[i] = true;
      }
    }
    if (err) return err;
  }

  // valor: prefere o que tem cara de dinheiro; se houver mais de um candidato, pede ajuda
  const strong = money.filter((m) => m.strong);
  const pool = strong.length > 0 ? strong : money;
  if (pool.length === 0) return { ok: false, error: `Não encontrei o valor do gasto. ${HELP}` };
  if (pool.length > 1) {
    const vals = pool.map((m) => raw[m.i]).join(" e ");
    return { ok: false, error: `Encontrei mais de um valor (${vals}). Marque o certo com R$, como "R$ 47". ${HELP}` };
  }
  const amount = pool[0];
  // números que não são o valor voltam para a descrição ("Posto 7 R$ 200")
  money.filter((m) => m !== amount).forEach((m) => (used[m.i] = false));
  if (amount.cents <= 0) return { ok: false, error: `O valor precisa ser maior que zero. ${HELP}` };
  if (installments < 1 || installments > 72) return { ok: false, error: "Use de 1 a 72 parcelas." };

  // descrição: o que sobrou, sem as palavras de ligação nas pontas
  const rest = raw.map((t, i) => (used[i] ? null : t.replace(/^[,;:!?()"']+|[,;:!?()"']+$/g, ""))).filter((t): t is string => Boolean(t));

  // pessoa cadastrada citada na frase: o gasto é dividido com ela
  let contactId: string | null = null;
  const found = findContact(rest, contacts);
  if (found === "ambiguous") return { ok: false, error: "Encontrei mais de uma pessoa na frase. Cite só uma por gasto." };
  if (found) {
    contactId = found.id;
    let start = found.start;
    let len = found.len;
    if (start > 0 && BEFORE_NAME.has(norm(rest[start - 1]))) {
      start--;
      len++;
    }
    rest.splice(start, len);
  } else if (percent !== null) {
    return { ok: false, error: 'Para dividir, cite uma pessoa cadastrada, como "mcdonalds 47 hoje maria 100%". O cadastro fica em Pessoas.' };
  }

  while (rest.length && FILLERS.has(norm(rest[0]))) rest.shift();
  while (rest.length && FILLERS.has(norm(rest[rest.length - 1]))) rest.pop();
  if (rest.length === 0) return { ok: false, error: `Faltou dizer com o que foi o gasto. ${HELP}` };

  const description = formatDescription(rest.join(" ")).slice(0, 120);
  const d: Date = date ?? base;
  return {
    ok: true,
    entry: {
      description,
      amount: amount.cents,
      date: isoDate(d),
      dateGiven: date !== null,
      installments,
      shared: shared && !contactId,
      contactId,
      percent,
    },
  };
}
