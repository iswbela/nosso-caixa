import { requireContext } from "@/lib/auth";
import { pageMonth } from "@/lib/data";
import { prisma } from "@/lib/db";
import { BillsView } from "./BillsView";

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const ctx = await requireContext();
  const { m } = await pageMonth(ctx.groupId, ctx.user.id, (await searchParams).m);
  const [bills, payments] = await Promise.all([
    prisma.bill.findMany({ where: { groupId: ctx.groupId }, orderBy: [{ dueDay: "asc" }, { title: "asc" }] }),
    prisma.payment.findMany({ where: { groupId: ctx.groupId, kind: "BILL", month: m }, select: { refId: true } }),
  ]);
  return <BillsView month={m} bills={bills} paidIds={payments.map((p) => p.refId)} />;
}
