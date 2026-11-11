import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { purchaseSchema } from "@/lib/schemas";
import { assertCard, shareFields } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, purchaseSchema);
  await assertCard(ctx.groupId, data.cardId);
  const share = await shareFields(ctx.groupId, { ...data, contactId: data.contactId ?? null });
  const p = await prisma.cardPurchase.create({
    data: {
      ...data,
      ...share,
      installments: data.recurring ? 1 : data.installments,
      endMonth: data.recurring ? (data.endMonth ?? null) : null,
      groupId: ctx.groupId,
      createdById: ctx.user.id,
    },
  });
  return json(p, 201);
});
