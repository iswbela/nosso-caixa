import { requireContext } from "@/lib/auth";
import { loadGroup } from "@/lib/data";
import { division } from "@/lib/finance";
import { currentMonth, parseMonthKey } from "@/lib/month";
import { HouseView } from "./HouseView";

export default async function HousePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? currentMonth();
  const { group, data, people } = await loadGroup(ctx.groupId, m);
  const div = division(data, m);
  return (
    <HouseView
      month={m}
      group={{ name: group.name, housingTarget: group.housingTarget }}
      members={people.map((p) => ({ userId: p.userId, name: p.name, email: p.email, color: p.color, role: p.role }))}
      division={{ total: div.total, perMember: div.perMember, items: div.items, transfers: div.transfers }}
    />
  );
}
