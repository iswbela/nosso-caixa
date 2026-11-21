import { prisma } from "@/lib/db";
import { apiContext, handler, HttpError, json } from "@/lib/api";

export const POST = handler(async () => {
  const ctx = await apiContext();
  if (ctx.membership.role === "OWNER") {
    const owners = await prisma.membership.count({ where: { groupId: ctx.groupId, role: "OWNER" } });
    if (owners <= 1) {
      throw new HttpError(400, "Você é o único dono. Torne outra pessoa dona ou exclua o grupo.");
    }
  }
  await prisma.$transaction([
    // compras divididas com quem sai voltam para quem pagou
    prisma.purchaseSplit.deleteMany({ where: { userId: ctx.user.id, purchase: { groupId: ctx.groupId } } }),
    prisma.membership.delete({ where: { id: ctx.membership.id } }),
  ]);
  await prisma.user.update({ where: { id: ctx.user.id }, data: { activeGroupId: null } });
  return json({ ok: true });
});
