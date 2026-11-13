import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { prisma } from "./db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session";

export const MEMBER_COLORS = ["#2563eb", "#f43f5e", "#16a34a", "#f59e0b", "#8b5cf6", "#0891b2", "#db2777", "#65a30d"];

/** `remember` = "Permanecer conectado": 30 dias. Sem ele, cookie de sessão (sem maxAge) e token curto. */
export async function createSessionCookie(userId: string, remember = true) {
  const token = await signSession(userId, remember);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: SESSION_DAYS * 86400 } : {}),
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Usuário logado (ou null). Cacheado por requisição. */
export const getUser = cache(async () => {
  const id = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!id) return null;
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, activeGroupId: true } });
});

/** Usuário + grupo ativo. Cria um grupo pessoal se o usuário ainda não tiver nenhum. */
export const getContext = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  let memberships = await prisma.membership.findMany({
    where: { userId: user.id },
    include: { group: { select: { id: true, name: true, _count: { select: { members: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length === 0) {
    await createGroup(user.id, `Casa de ${user.name.split(" ")[0]}`);
    memberships = await prisma.membership.findMany({
      where: { userId: user.id },
      include: { group: { select: { id: true, name: true, _count: { select: { members: true } } } } },
    });
  }
  const active = memberships.find((m) => m.groupId === user.activeGroupId) ?? memberships[0];
  return {
    user,
    membership: active,
    groupId: active.groupId,
    groups: memberships.map((m) => ({ id: m.group.id, name: m.group.name, members: m.group._count.members })),
  };
});

export async function requireContext() {
  const ctx = await getContext();
  if (!ctx) redirect("/login");
  return ctx;
}

export async function createGroup(userId: string, name: string) {
  const group = await prisma.group.create({
    data: { name, members: { create: { userId, role: "OWNER", color: MEMBER_COLORS[0] } } },
  });
  await prisma.user.update({ where: { id: userId }, data: { activeGroupId: group.id } });
  return group;
}
