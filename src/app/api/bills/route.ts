import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { billSchema } from "@/lib/schemas";
import { assertMember } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, billSchema);
  const payerId = data.payerId || ctx.user.id;
  await assertMember(ctx.groupId, payerId);
  const bill = await prisma.bill.create({
    data: { ...data, payerId, endMonth: data.endMonth ?? null, note: data.note || null, groupId: ctx.groupId },
  });
  return json(bill, 201);
});
