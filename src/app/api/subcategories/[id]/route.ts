import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { subcategorySchema } from "@/lib/schemas";
import { assertSubcategory, assertUniqueSubcategory } from "@/lib/guards";

type P = { params: Promise<{ id: string }> };

// Só o nome muda: trocar a categoria de cima mexeria em todas as compras e palavras-chave dela.
export const PATCH = handler(async (req: Request, { params }: P) => {
  const ctx = await apiContext();
  const s = await assertSubcategory(ctx.groupId, (await params).id);
  const { name } = await body(req, subcategorySchema.pick({ name: true }));
  await assertUniqueSubcategory(ctx.groupId, s.category, name, s.id);
  return json(await prisma.subcategory.update({ where: { id: s.id }, data: { name }, select: { id: true, category: true, name: true } }));
});

// As compras e palavras-chave dela continuam na categoria de cima (a coluna vira null).
export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const s = await assertSubcategory(ctx.groupId, (await params).id);
  await prisma.subcategory.delete({ where: { id: s.id } });
  return json({ ok: true });
});
