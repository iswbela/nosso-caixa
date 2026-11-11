import "server-only";
import { HttpError } from "./api";
import type { PluggyTransaction } from "./open-finance";

// Cliente mínimo da API da Pluggy (https://docs.pluggy.ai). As credenciais ficam só no servidor:
// PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET nunca vão para o navegador.

const BASE = "https://api.pluggy.ai";

/** Erro vindo da Pluggy, já com mensagem para a pessoa. Falhas de lá viram 502 (o problema não é do pedido). */
export class PluggyError extends HttpError {
  constructor(status: number, message: string) {
    super(status === 400 || status === 404 || status === 503 ? status : 502, message);
  }
}

export function pluggyEnabled(): boolean {
  return Boolean(process.env.PLUGGY_CLIENT_ID && process.env.PLUGGY_CLIENT_SECRET);
}

// A chave da API vale 2 horas; reaproveitamos por 1h50.
let cached: { key: string; until: number } | null = null;

async function apiKey(): Promise<string> {
  if (cached && cached.until > Date.now()) return cached.key;
  if (!pluggyEnabled()) throw new PluggyError(503, "Open Finance não configurado: defina PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET no servidor.");
  const res = await fetch(`${BASE}/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId: process.env.PLUGGY_CLIENT_ID, clientSecret: process.env.PLUGGY_CLIENT_SECRET }),
    cache: "no-store",
  });
  if (!res.ok) throw new PluggyError(res.status, "A Pluggy recusou as credenciais (confira PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).");
  const { apiKey: key } = (await res.json()) as { apiKey: string };
  cached = { key, until: Date.now() + 110 * 60_000 };
  return key;
}

async function get<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const url = new URL(path, BASE);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const send = async () => fetch(url, { headers: { "X-API-KEY": await apiKey() }, cache: "no-store" });
  let res = await send();
  if (res.status === 401 || res.status === 403) {
    cached = null; // chave vencida: pede outra uma vez
    res = await send();
  }
  if (res.status === 404) throw new PluggyError(404, "Conexão não encontrada na Pluggy. Confira o id do item.");
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new PluggyError(res.status, err.message || `A Pluggy respondeu com erro ${res.status}.`);
  }
  return (await res.json()) as T;
}

export interface PluggyItem {
  id: string;
  status: string;
  executionStatus?: string;
  lastUpdatedAt?: string | null;
  connector?: { name?: string } | null;
  error?: { code?: string; message?: string } | null;
}

export interface PluggyAccount {
  id: string;
  type: string;
  subtype?: string;
  name: string;
  marketingName?: string | null;
  number?: string | null;
  creditData?: { brand?: string | null; creditLimit?: number | null } | null;
}

export const getItem = (itemId: string) => get<PluggyItem>(`/items/${encodeURIComponent(itemId)}`);

/** Só as contas de cartão de crédito do item. */
export async function creditCardAccounts(itemId: string): Promise<PluggyAccount[]> {
  const { results } = await get<{ results: PluggyAccount[] }>("/accounts", { itemId, type: "CREDIT" });
  return results.filter((a) => a.type === "CREDIT");
}

/** Transações de uma conta a partir de `from` ("AAAA-MM-DD"), seguindo o cursor de GET /v2/transactions. */
export async function transactionsSince(accountId: string, from: string): Promise<PluggyTransaction[]> {
  const all: PluggyTransaction[] = [];
  let after: string | undefined;
  for (let n = 0; n < 50; n++) {
    const r = await get<{ results: PluggyTransaction[]; next: string | null }>("/v2/transactions", { accountId, dateFrom: from, after });
    all.push(...r.results);
    if (!r.next) break;
    // `next` é a query string pronta ("?accountId=...&after=..."); usamos só o cursor
    after = new URLSearchParams(r.next.replace(/^\?/, "")).get("after") ?? undefined;
    if (!after) break;
  }
  return all;
}
