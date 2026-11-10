import { requireContext } from "@/lib/auth";
import { loadGroup } from "@/lib/data";
import { dashboard } from "@/lib/finance";
import { currentMonth, parseMonthKey } from "@/lib/month";
import { Dashboard } from "@/components/dashboard/Dashboard";

export default async function Home({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? currentMonth();
  const { data } = await loadGroup(ctx.groupId, m);
  const d = dashboard(data, ctx.user.id, m, new Date());
  return <Dashboard d={d} />;
}
