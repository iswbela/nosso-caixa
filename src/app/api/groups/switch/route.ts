import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { assertMember } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { groupId } = await body(req, z.object({ groupId: z.string() }));
  await assertMember(groupId, ctx.user.id);
  await prisma.user.update({ where: { id: ctx.user.id }, data: { activeGroupId: groupId } });
  return json({ ok: true });
});
