import { prisma } from "@/lib/db";
import { HttpError, apiContext, handler, json } from "@/lib/api";
import { notFound } from "@/lib/guards";
import { rateLimit } from "@/lib/rate-limit";
import { syncConnection } from "@/lib/bank-sync";

type P = { params: Promise<{ id: string }> };

export const maxDuration = 60;

// "Sincronizar agora". A Pluggy só atualiza os dados do banco uma vez por dia, então limitamos as chamadas.
export const POST = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const conn = await prisma.bankConnection.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!conn) notFound("Conexão");
  if (!rateLimit(`bank-sync:${conn.id}`, 5, 10 * 60_000)) throw new HttpError(429, "Muitas sincronizações seguidas. Tente de novo em alguns minutos.");
  return json(await syncConnection(conn.id));
});
