import { notFound } from "next/navigation";
import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadBoxes, loadPlanBasis, planLite, visiblePlans } from "@/lib/plan-data";
import { loadFx } from "@/lib/fx-data";
import { PlanView } from "../PlanView";

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const row = await prisma.plan.findFirst({ where: { id: (await params).id, ...visiblePlans(ctx.groupId, ctx.user.id) } });
  if (!row) notFound();
  const plan = planLite(row);
  const [{ m0, basis, members }, boxes, fx] = await Promise.all([loadPlanBasis(ctx.groupId, ctx.user.id, plan.startMonth), loadBoxes(ctx.groupId, ctx.user.id), loadFx()]);
  return <PlanView plan={plan} basis={basis[plan.scope]} m0={m0} members={members} fx={fx} box={boxes.find((b) => b.id === plan.boxId) ?? null} />;
}
