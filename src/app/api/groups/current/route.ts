import { prisma } from "@/lib/db";
import { body, handler, json, requireOwner } from "@/lib/api";
import { groupUpdateSchema } from "@/lib/schemas";

export const PATCH = handler(async (req: Request) => {
  const ctx = await requireOwner();
  const data = await body(req, groupUpdateSchema);
  await prisma.group.update({ where: { id: ctx.groupId }, data });
  return json({ ok: true });
});

export const DELETE = handler(async () => {
  const ctx = await requireOwner();
  await prisma.user.updateMany({ where: { activeGroupId: ctx.groupId }, data: { activeGroupId: null } });
  await prisma.group.delete({ where: { id: ctx.groupId } });
  return json({ ok: true });
});
