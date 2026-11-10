import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { cardSchema } from "@/lib/schemas";
import { assertMember } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, cardSchema);
  const ownerId = data.ownerId || ctx.user.id;
  await assertMember(ctx.groupId, ownerId);
  const card = await prisma.card.create({ data: { ...data, name: data.name ?? "", ownerId, groupId: ctx.groupId } });
  return json(card, 201);
});
