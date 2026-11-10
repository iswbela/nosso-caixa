import { apiContext, body, handler, json } from "@/lib/api";
import { createGroup } from "@/lib/auth";
import { groupSchema } from "@/lib/schemas";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const { name } = await body(req, groupSchema);
  const g = await createGroup(ctx.user.id, name);
  return json({ id: g.id }, 201);
});
