import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { importUndoSchema } from "@/lib/schemas";
import { notFound } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

// Desfaz ou refaz uma fatura importada. Nada é apagado: as compras da importação
// só deixam de contar enquanto ela estiver desfeita.
export const PATCH = handler(async (req: Request, { params }: P) => {
  const ctx = await apiContext();
  const { undone } = await body(req, importUndoSchema);
  const imp = await prisma.statementImport.findFirst({ where: { id: (await params).id, groupId: ctx.groupId } });
  if (!imp) notFound("Importação");
  const updated = await prisma.statementImport.update({
    where: { id: imp.id },
    data: { undoneAt: undone ? (imp.undoneAt ?? new Date()) : null },
  });
  return json(updated);
});
