import { notFound } from "next/navigation";
import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadBoxes, loadPlanBasis, planLite, visiblePlans } from "@/lib/plan-data";
import { loadFx } from "@/lib/fx-data";
import { PlanWizard } from "../PlanWizard";

/** Wizard de planejamento. `?caixinha=id` abre a partir de uma caixinha; `?editar=id&passo=n` revê um plano. */
export default async function NewPlanPage({ searchParams }: { searchParams: Promise<{ caixinha?: string; editar?: string; passo?: string }> }) {
  const ctx = await requireContext();
  const sp = await searchParams;
  const row = sp.editar ? await prisma.plan.findFirst({ where: { id: sp.editar, ...visiblePlans(ctx.groupId, ctx.user.id) } }) : null;
  if (sp.editar && !row) notFound();
  const initial = row ? planLite(row) : null;
  const [{ m0, basis, dailyBudget, members }, boxes, fx] = await Promise.all([
    loadPlanBasis(ctx.groupId, ctx.user.id, initial?.startMonth),
    loadBoxes(ctx.groupId, ctx.user.id),
    loadFx(),
  ]);
  // só caixinhas ainda sem plano podem iniciar um novo
  const prefillBox = !initial ? (boxes.find((b) => b.id === sp.caixinha && b.planId == null) ?? null) : null;
  return (
    <PlanWizard
      key={initial?.id ?? prefillBox?.id ?? "novo"}
      m0={m0}
      basis={basis}
      dailyBudget={dailyBudget}
      members={members}
      boxes={boxes}
      fx={fx}
      initial={initial}
      prefillBox={prefillBox}
      initialStep={Number(sp.passo) || 1}
    />
  );
}
