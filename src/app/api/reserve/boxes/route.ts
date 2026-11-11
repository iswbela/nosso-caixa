import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { boxSchema } from "@/lib/schemas";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, boxSchema);
  const box = await prisma.reserveBox.create({ data: { ...data, groupId: ctx.groupId, createdById: ctx.user.id } });
  return json(box, 201);
});
