import "server-only";
import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type output } from "zod";
import { getContext } from "./auth";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** Envolve um handler de rota com tratamento uniforme de erros. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (e instanceof ZodError) return json({ error: e.issues[0]?.message ?? "Dados inválidos" }, 400);
      console.error(e);
      return json({ error: "Erro interno" }, 500);
    }
  };
}

export async function body<S extends ZodTypeAny>(req: Request, schema: S): Promise<output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "JSON inválido");
  }
  return schema.parse(raw);
}

export async function apiContext() {
  const ctx = await getContext();
  if (!ctx) throw new HttpError(401, "Não autenticado");
  return ctx;
}

export async function requireOwner() {
  const ctx = await apiContext();
  if (ctx.membership.role !== "OWNER") throw new HttpError(403, "Apenas o dono do grupo pode fazer isso");
  return ctx;
}
