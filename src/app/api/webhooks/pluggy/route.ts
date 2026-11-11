import { prisma } from "@/lib/db";
import { handler, json } from "@/lib/api";
import { syncConnection } from "@/lib/bank-sync";
import { headerMatches } from "@/lib/secret";

// Aviso da Pluggy de que chegaram dados novos. A Pluggy não assina os webhooks, então:
//  1. o webhook é cadastrado (POST /webhooks) com o cabeçalho X-Webhook-Secret = $PLUGGY_WEBHOOK_SECRET;
//  2. o corpo é só um sinal: os dados são sempre lidos de novo pela API, com as nossas credenciais.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const EVENTS = new Set(["item/updated", "transactions/created", "transactions/updated", "transactions/deleted"]);

export const POST = handler(async (req: Request) => {
  if (!headerMatches(req.headers.get("x-webhook-secret"), process.env.PLUGGY_WEBHOOK_SECRET)) return json({ error: "Não autorizado" }, 401);
  const event = (await req.json().catch(() => null)) as { event?: string; itemId?: string; clientId?: string } | null;
  if (!event?.event || !event.itemId || !EVENTS.has(event.event)) return json({ ok: true });
  if (event.clientId && event.clientId !== process.env.PLUGGY_CLIENT_ID) return json({ ok: true });
  const conn = await prisma.bankConnection.findUnique({ where: { itemId: event.itemId }, select: { id: true } });
  if (conn) await syncConnection(conn.id);
  return json({ ok: true });
});
