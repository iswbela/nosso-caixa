import { requireContext } from "@/lib/auth";
import { loadGroup, startMonth } from "@/lib/data";
import { balance, trackingStartOf } from "@/lib/finance";
import { parseMonthKey } from "@/lib/month";
import { FlowView } from "./FlowView";

export default async function FlowPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? (await startMonth(ctx.groupId, ctx.user.id));
  const { data } = await loadGroup(ctx.groupId, m);
  const months = Array.from({ length: 12 }, (_, k) => m - 5 + k).map((mm) => {
    const b = balance(data, ctx.user.id, mm);
    return { month: mm, tracked: b.tracked, salary: b.salary, casa: b.casa, pessoais: b.pessoais, dia: b.dia, sobra: b.sobra };
  });
  return <FlowView month={m} months={months} since={trackingStartOf(data, ctx.user.id)} />;
}
