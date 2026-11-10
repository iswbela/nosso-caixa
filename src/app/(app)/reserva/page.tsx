import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ReserveView } from "./ReserveView";

export default async function ReservePage() {
  const ctx = await requireContext();
  const [group, movements, agg] = await Promise.all([
    prisma.group.findUniqueOrThrow({ where: { id: ctx.groupId }, select: { reserveGoal: true } }),
    prisma.reserveMovement.findMany({ where: { groupId: ctx.groupId }, orderBy: { date: "desc" }, take: 200 }),
    prisma.reserveMovement.aggregate({ where: { groupId: ctx.groupId }, _sum: { amount: true } }),
  ]);
  return (
    <ReserveView
      goal={group.reserveGoal}
      total={agg._sum.amount ?? 0}
      movements={movements.map((m) => ({ ...m, date: m.date.toISOString() }))}
    />
  );
}
