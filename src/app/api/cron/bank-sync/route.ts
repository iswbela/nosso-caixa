import { handler, json } from "@/lib/api";
import { syncAll } from "@/lib/bank-sync";
import { headerMatches } from "@/lib/secret";

// Tarefa agendada que traz as compras do Open Finance (Vercel Cron, ver vercel.json,
// ou qualquer agendador que chame com o cabeçalho  Authorization: Bearer $CRON_SECRET).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = handler(async (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!headerMatches(req.headers.get("authorization"), secret ? `Bearer ${secret}` : undefined)) return json({ error: "Não autorizado" }, 401);
  return json(await syncAll());
});
