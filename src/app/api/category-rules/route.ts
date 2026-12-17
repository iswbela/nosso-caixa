import { prisma } from "@/lib/db";
import { HttpError, apiContext, body, handler, json } from "@/lib/api";
import { categoryRuleSchema } from "@/lib/schemas";
import { assertSubcategory } from "@/lib/guards";

/** Cria a palavra-chave do grupo (ou troca a categoria, se ela já existe). */
export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { keyword, category, subcategoryId } = await body(req, categoryRuleSchema);
  if (subcategoryId && (await assertSubcategory(ctx.groupId, subcategoryId)).category !== category) {
    throw new HttpError(400, "A subcategoria é de outra categoria");
  }
  const sub = subcategoryId ?? null;
  const rule = await prisma.categoryRule.upsert({
    where: { groupId_keyword: { groupId: ctx.groupId, keyword } },
    create: { groupId: ctx.groupId, createdById: ctx.user.id, keyword, category, subcategoryId: sub },
    update: { category, subcategoryId: sub },
  });
  return json(rule, 201);
});
