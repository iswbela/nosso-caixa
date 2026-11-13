import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { body, handler, HttpError, json } from "@/lib/api";
import { loginSchema } from "@/lib/schemas";
import { createSessionCookie } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/rate-limit";

// Hash gerado na carga do módulo para manter o tempo de resposta igual quando o e-mail não existe.
const DUMMY = bcrypt.hashSync("nosso-caixa-dummy-password", 12);

export const POST = handler(async (req: Request) => {
  const data = await body(req, loginSchema);
  if (!rateLimit(`login:${clientIp(req)}:${data.email}`, 8)) {
    throw new HttpError(429, "Muitas tentativas. Aguarde um minuto.");
  }
  const user = await prisma.user.findUnique({ where: { email: data.email } });
  const ok = await bcrypt.compare(data.password, user?.passwordHash ?? DUMMY);
  if (!user || !ok) throw new HttpError(401, "E-mail ou senha incorretos");
  await createSessionCookie(user.id, data.remember ?? true);
  return json({ ok: true });
});
