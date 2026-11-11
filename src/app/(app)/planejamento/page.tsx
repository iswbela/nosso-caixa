import Link from "next/link";
import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Icon } from "@/components/Icons";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { PLAN_KIND_LABEL, projectPlan, type PlanKind } from "@/lib/plan";
import { loadPlanBasis, planLite, visiblePlans } from "@/lib/plan-data";

export default async function PlanningPage() {
  const ctx = await requireContext();
  const rows = await prisma.plan.findMany({ where: visiblePlans(ctx.groupId, ctx.user.id), orderBy: { targetMonth: "asc" } });
  const plans = rows.map(planLite);
  const from = plans.length ? Math.min(...plans.map((p) => p.startMonth)) : undefined;
  const { basis, members } = await loadPlanBasis(ctx.groupId, ctx.user.id, from);

  return (
    <>
      <section className="panel page-head">
        <div>
          <h1>Planejamento</h1>
          <p>Quanto vai sobrar até uma data, com as faturas reais, os salários e o que só você sabe.</p>
        </div>
        <div className="actions">
          <Link className="btn primary" href="/planejamento/novo">
            <Icon name="plus" /> Novo planejamento
          </Link>
        </div>
      </section>

      {plans.length === 0 ? (
        <section className="panel">
          <div className="empty" style={{ padding: "44px 20px" }}>
            <b style={{ color: "var(--text)", fontSize: 14 }}>Nenhum plano ainda</b>
            <span style={{ maxWidth: 440 }}>
              Vai viajar, comprar algo grande ou só quer saber até onde chega? Respondo com as suas faturas e salários e pergunto o resto: gastos do dia a dia e dinheiro extra que pode entrar.
            </span>
            <Link className="btn primary" href="/planejamento/novo">
              Começar
            </Link>
          </div>
        </section>
      ) : (
        <div className="plan-cards">
          {plans.map((p) => {
            const proj = projectPlan(basis[p.scope], p);
            const total = p.countLikely ? proj.withLikely : proj.certain;
            return (
              <Link key={p.id} href={`/planejamento/${p.id}`} className="panel plan-card">
                <span className="label">
                  {PLAN_KIND_LABEL[p.kind as PlanKind] ?? "Plano"} · {monthLabel(p.targetMonth)}
                  {p.scope === "ME" && members > 1 ? " · só meu" : ""}
                </span>
                <h3>{p.name}</h3>
                <span className="v" style={{ color: total < 0 ? "var(--red)" : undefined }}>{brl(total)}</span>
                {p.cost != null && p.cost > 0 ? (
                  <span className={`pill ${total >= p.cost ? "green" : "red"}`} style={{ alignSelf: "flex-start" }}>
                    {total >= p.cost ? `Sobram ${brl(total - p.cost)}` : `Faltam ${brl(p.cost - total)}`}
                  </span>
                ) : (
                  <span className="label">previstos para o mês</span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
