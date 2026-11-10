import { apiContext, handler, json } from "@/lib/api";
import { createInvite } from "@/lib/invites";

export const POST = handler(async (req: Request) => {
  const ctx = await apiContext();
  const inv = await createInvite(ctx.groupId, ctx.user.id);
  const base = process.env.APP_URL || new URL(req.url).origin;
  return json({ code: inv.code, url: `${base}/convite/${inv.code}`, expiresAt: inv.expiresAt }, 201);
});
