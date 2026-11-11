import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Compara um cabeçalho com o segredo esperado sem vazar tempo. Sem segredo configurado, nega sempre. */
export function headerMatches(got: string | null, want: string | undefined): boolean {
  if (!want) return false;
  const a = Buffer.from(got ?? "");
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}
