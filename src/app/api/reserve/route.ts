import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { reserveSchema } from "@/lib/schemas";
import { assertBox } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, reserveSchema);
  if (data.boxId) await assertBox(ctx.groupId, data.boxId);
  const mv = await prisma.reserveMovement.create({ data: { ...data, groupId: ctx.groupId, userId: ctx.user.id } });
  return json(mv, 201);
});
