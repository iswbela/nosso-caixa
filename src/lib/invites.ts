import "server-only";
import { randomBytes } from "crypto";
import { prisma } from "./db";
import { HttpError } from "./api";
import { MEMBER_COLORS } from "./auth";

export async function createInvite(groupId: string, userId: string) {
  const code = randomBytes(12).toString("base64url");
  return prisma.invite.create({
    data: { groupId, code, createdById: userId, expiresAt: new Date(Date.now() + 7 * 86400000) },
  });
}

export async function findValidInvite(code: string) {
  const inv = await prisma.invite.findUnique({ where: { code }, include: { group: { select: { name: true } } } });
  if (!inv || inv.usedAt || inv.expiresAt < new Date()) return null;
  return inv;
}

export async function acceptInvite(code: string, userId: string) {
  const inv = await findValidInvite(code);
  if (!inv) throw new HttpError(410, "Convite inválido ou expirado");
  const already = await prisma.membership.findUnique({
    where: { userId_groupId: { userId, groupId: inv.groupId } },
  });
  if (!already) {
    const count = await prisma.membership.count({ where: { groupId: inv.groupId } });
    await prisma.$transaction([
      prisma.membership.create({
        data: { userId, groupId: inv.groupId, color: MEMBER_COLORS[count % MEMBER_COLORS.length] },
      }),
      prisma.invite.update({ where: { id: inv.id }, data: { usedAt: new Date() } }),
    ]);
  }
  await prisma.user.update({ where: { id: userId }, data: { activeGroupId: inv.groupId } });
  return inv.groupId;
}
