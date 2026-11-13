import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { body, handler, HttpError, json } from "@/lib/api";
import { registerSchema } from "@/lib/schemas";
import { createGroup, createSessionCookie } from "@/lib/auth";
import { acceptInvite } from "@/lib/invites";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export const POST = handler(async (req: Request) => {
  if (!rateLimit(`register:${clientIp(req)}`, 5)) throw new HttpError(429, "Muitas tentativas. Aguarde um minuto.");
  const data = await body(req, registerSchema);
  const exists = await prisma.user.findUnique({ where: { email: data.email } });
  if (exists) throw new HttpError(409, "Já existe uma conta com esse e-mail");
  const user = await prisma.user.create({
    data: { name: data.name, email: data.email, passwordHash: await bcrypt.hash(data.password, 12) },
  });
  let joined = false;
  if (data.invite) {
    joined = await acceptInvite(data.invite, user.id)
      .then(() => true)
      .catch(() => false);
  }
  if (!joined) await createGroup(user.id, `Casa de ${data.name.split(" ")[0]}`);
  await createSessionCookie(user.id, data.remember ?? true);
  return json({ ok: true }, 201);
});
