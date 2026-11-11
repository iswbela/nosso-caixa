import { prisma } from "@/lib/db";
import { apiContext, body, handler, json } from "@/lib/api";
import { contactSchema } from "@/lib/schemas";
import { assertUniqueContactName } from "@/lib/guards";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const data = await body(req, contactSchema);
  await assertUniqueContactName(ctx.groupId, data.name);
  const c = await prisma.contact.create({ data: { ...data, groupId: ctx.groupId, createdById: ctx.user.id } });
  return json(c, 201);
});
