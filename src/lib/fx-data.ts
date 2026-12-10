import "server-only";
import { prisma } from "./db";
import { FOREIGN, parseAwesome, parseFrankfurter, type Currency, type Fx, type FxRates } from "./fx";

/** De quanto em quanto tempo a cotação é buscada de novo. */
const TTL_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 4000;

const PAIRS = FOREIGN.map((c) => `${c}-BRL`).join(",");
/** Fontes públicas, sem chave. A segunda só é usada se a primeira falhar ou vier incompleta. */
const SOURCES: { name: string; url: string; parse: (json: unknown) => FxRates }[] = [
  { name: "awesomeapi", url: `https://economia.awesomeapi.com.br/json/last/${PAIRS}`, parse: parseAwesome },
  { name: "frankfurter", url: `https://api.frankfurter.dev/v1/latest?base=BRL&symbols=${FOREIGN.join(",")}`, parse: parseFrankfurter },
];

async function fetchRates(): Promise<{ rates: FxRates; source: string } | null> {
  for (const s of SOURCES) {
    try {
      const res = await fetch(s.url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" } });
      if (!res.ok) continue;
      const rates = s.parse(await res.json());
      if (FOREIGN.every((c) => rates[c])) return { rates, source: s.name };
    } catch {
      // tenta a próxima fonte
    }
  }
  return null;
}

let inflight: Promise<Fx> | null = null;

async function refresh(): Promise<Fx> {
  const rows = await prisma.fxRate.findMany();
  const saved: FxRates = {};
  for (const r of rows) if ((FOREIGN as string[]).includes(r.code)) saved[r.code as Currency] = r.rate;
  const oldest = rows.length ? Math.min(...rows.map((r) => r.fetchedAt.getTime())) : 0;
  const complete = FOREIGN.every((c) => saved[c]);
  if (complete && Date.now() - oldest < TTL_MS) return { rates: saved, at: new Date(oldest).toISOString(), stale: false };

  const fresh = await fetchRates();
  if (!fresh) return { rates: saved, at: oldest ? new Date(oldest).toISOString() : null, stale: true };
  const now = new Date();
  await prisma.$transaction(
    FOREIGN.map((c) =>
      prisma.fxRate.upsert({
        where: { code: c },
        create: { code: c, rate: fresh.rates[c]!, source: fresh.source, fetchedAt: now },
        update: { rate: fresh.rates[c]!, source: fresh.source, fetchedAt: now },
      }),
    ),
  ).catch(() => {});
  return { rates: fresh.rates, at: now.toISOString(), stale: false };
}

/**
 * Cotação do dia de cada moeda, em reais. Fica guardada no banco por uma hora; se a busca falhar,
 * valem as últimas cotações guardadas (`stale`). Nunca lança: sem cotação nenhuma, `rates` vem vazio.
 */
export function loadFx(): Promise<Fx> {
  inflight ??= refresh()
    .catch((): Fx => ({ rates: {}, at: null, stale: true }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
