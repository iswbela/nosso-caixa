// Sessão stateless (JWT assinado em cookie httpOnly) — funciona em várias instâncias sem estado compartilhado.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "nc_session";
export const SESSION_DAYS = 30;
/** Sem "permanecer conectado": o cookie some ao fechar o navegador e o token vale só isto. */
export const SESSION_SHORT_HOURS = 12;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET ausente ou muito curto (mínimo 32 caracteres).");
  return new TextEncoder().encode(s);
}

export async function signSession(userId: string, remember = true): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(remember ? `${SESSION_DAYS}d` : `${SESSION_SHORT_HOURS}h`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
