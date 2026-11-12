import { requireContext } from "@/lib/auth";
import { loadGroup, pageMonth } from "@/lib/data";
import { balance, trackingStartOf } from "@/lib/finance";
import { FlowView } from "./FlowView";

export default async function FlowPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m, first } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const { data } = await loadGroup(ctx.groupId, m);
  // 12 meses ao redor do mês em tela, sem nenhum antes da primeira fatura importada
  const from = Math.max(m - 5, first ?? -Infinity);
  const months = Array.from({ length: 12 }, (_, k) => from + k).map((mm) => {
    const b = balance(data, ctx.user.id, mm);
    return { month: mm, tracked: b.tracked, salary: b.salary, casa: b.casa, pessoais: b.pessoais, dia: b.dia, sobra: b.sobra };
  });
  return <FlowView month={m} months={months} since={trackingStartOf(data, ctx.user.id)} />;
}
