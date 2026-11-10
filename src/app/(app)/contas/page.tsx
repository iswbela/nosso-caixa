import { requireContext } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { currentMonth, parseMonthKey } from "@/lib/month";
import { BillsView } from "./BillsView";

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const m = parseMonthKey((await searchParams).m) ?? currentMonth();
  const [bills, payments] = await Promise.all([
    prisma.bill.findMany({ where: { groupId: ctx.groupId }, orderBy: [{ dueDay: "asc" }, { title: "asc" }] }),
    prisma.payment.findMany({ where: { groupId: ctx.groupId, kind: "BILL", month: m }, select: { refId: true } }),
  ]);
  return <BillsView month={m} bills={bills} paidIds={payments.map((p) => p.refId)} />;
}
