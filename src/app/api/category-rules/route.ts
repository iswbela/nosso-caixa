import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { categoryRuleSchema } from "@/lib/schemas";

/** Cria a palavra-chave do grupo (ou troca a categoria, se ela já existe). */
export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { keyword, category } = await body(req, categoryRuleSchema);
  const rule = await prisma.categoryRule.upsert({
    where: { groupId_keyword: { groupId: ctx.groupId, keyword } },
    create: { groupId: ctx.groupId, createdById: ctx.user.id, keyword, category },
    update: { category },
  });
  return json(rule, 201);
});
