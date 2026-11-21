import { z } from "zod";
import { prisma } from "@/lib/db";
import { apiContext, body, handler, HttpError, json } from "@/lib/api";
import { memberUpdateSchema } from "@/lib/schemas";
import { assertMember } from "@/lib/guards";

type P = { params: Promise<{ userId: string }> };

export const PATCH = handler(async (req: Request, { params }: P) => {
  const ctx = await apiContext();
  const { userId } = await params;
  const isOwner = ctx.membership.role === "OWNER";
  const data = await body(req, memberUpdateSchema.extend({ role: z.enum(["OWNER", "MEMBER"]).optional() }));
  if (userId !== ctx.user.id && !isOwner) throw new HttpError(403, "Sem permissão");
  if (data.dashboardCards && userId !== ctx.user.id) {
    throw new HttpError(403, "Cada pessoa personaliza a própria visão geral");
  }
  if ((data.sharePercent !== undefined || data.role) && !isOwner) {
    throw new HttpError(403, "Apenas o dono do grupo altera isso");
  }
  const m = await assertMember(ctx.groupId, userId);
  await prisma.membership.update({ where: { id: m.id }, data });
  return json({ ok: true });
});

export const DELETE = handler(async (_req: Request, { params }: P) => {
  const ctx = await apiContext();
  const { userId } = await params;
  if (ctx.membership.role !== "OWNER") throw new HttpError(403, "Apenas o dono remove pessoas");
  if (userId === ctx.user.id) throw new HttpError(400, "Para sair, use a opção Sair do grupo");
  const m = await assertMember(ctx.groupId, userId);
  await prisma.$transaction([
    // compras divididas com a pessoa voltam para quem pagou
    prisma.purchaseSplit.deleteMany({ where: { userId, purchase: { groupId: ctx.groupId } } }),
    prisma.membership.delete({ where: { id: m.id } }),
  ]);
  return json({ ok: true });
});
