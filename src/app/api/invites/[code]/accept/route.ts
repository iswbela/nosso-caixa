import { apiContext, handler, json } from "@/lib/api";
import { acceptInvite } from "@/lib/invites";

export const POST = handler(async (_req: Request, { params }: { params: Promise<{ code: string }> }) => {
  const ctx = await apiContext();
  const groupId = await acceptInvite((await params).code, ctx.user.id);
  return json({ groupId });
});
