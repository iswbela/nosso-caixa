import Link from "next/link";
import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Icon } from "@/components/Icons";
import { brl } from "@/lib/money";
import { monthLabel } from "@/lib/month";
import { chosenOption, firstMonthCovering, PLAN_KIND_LABEL, PLAN_MAX_MONTHS, planCost, projectPlan, type PlanKind } from "@/lib/plan";
import { loadPlanBasis, planLite, visiblePlans } from "@/lib/plan-data";
import { loadFx } from "@/lib/fx-data";
import { FxConverter } from "./PlanCosts";

export default async function PlanningPage() {
  const ctx = await requireContext();
  const rows = await prisma.plan.findMany({ where: visiblePlans(ctx.groupId, ctx.user.id), orderBy: { targetMonth: "asc" } });
  const plans = rows.map(planLite);
  const from = plans.length ? Math.min(...plans.map((p) => p.startMonth)) : undefined;
  const [{ basis, members, m0 }, fx] = await Promise.all([loadPlanBasis(ctx.groupId, ctx.user.id, from), loadFx()]);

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
            const cost = planCost(p, fx.rates);
            const chosen = p.details ? chosenOption(p.details) : null;
            // quando o dinheiro não chega no mês-alvo: o primeiro mês em que chega, olhando além dele
            const fit =
              cost != null && cost > 0 && total < cost
                ? firstMonthCovering(projectPlan(basis[p.scope], { ...p, targetMonth: p.startMonth + PLAN_MAX_MONTHS }).months, cost, p.countLikely, Math.max(m0, p.startMonth))
                : null;
            return (
              <Link key={p.id} href={`/planejamento/${p.id}`} className="panel plan-card">
                <span className="label">
                  {PLAN_KIND_LABEL[p.kind as PlanKind] ?? "Plano"} · {monthLabel(p.targetMonth)}
                  {p.scope === "ME" && members > 1 ? " · só meu" : ""}
                </span>
                <h3>{p.name}</h3>
                {chosen && (
                  <span className="label">
                    {chosen.destination} · {chosen.weeks} {chosen.weeks === 1 ? "semana" : "semanas"}
                    {chosen.agency ? ` · ${chosen.agency}` : ""}
                  </span>
                )}
                <span className="v" style={{ color: total < 0 ? "var(--red)" : undefined }}>{brl(total)}</span>
                {cost != null && cost > 0 ? (
                  <>
                    <span className={`pill ${total >= cost ? "green" : "red"}`} style={{ alignSelf: "flex-start" }}>
                      {total >= cost ? `Sobram ${brl(total - cost)}` : `Faltam ${brl(cost - total)}`}
                    </span>
                    {total < cost && <span className="label">{fit != null ? `Cabe a partir de ${monthLabel(fit).toLowerCase()}` : "Não cabe nos próximos 3 anos"}</span>}
                  </>
                ) : (
                  <span className="label">previstos para o mês</span>
                )}
              </Link>
            );
          })}
        </div>
      )}

      <FxConverter fx={fx} />
    </>
  );
}
