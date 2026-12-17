import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { subcategorySchema } from "@/lib/schemas";
import { assertUniqueSubcategory } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, subcategorySchema);
  await assertUniqueSubcategory(ctx.groupId, data.category, data.name);
  const s = await prisma.subcategory.create({ data: { ...data, groupId: ctx.groupId }, select: { id: true, category: true, name: true } });
  return json(s, 201);
});
