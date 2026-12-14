// Cards personalizáveis da visão geral (os dois espaços que antes eram fixos em "Divisão da casa" e "Moradia").

export const DASH_WIDGETS = ["divisao", "moradia", "categorias", "proximos", "assinaturas", "reserva", "oculto"] as const;
export type DashWidget = (typeof DASH_WIDGETS)[number];

export const DEFAULT_DASH_CARDS: DashWidget[] = ["divisao", "moradia"];

export const WIDGET_INFO: Record<DashWidget, { label: string; hint: string }> = {
  divisao: { label: "Divisão da casa", hint: "Quem pagou cada conta compartilhada e quem deve devolver quanto." },
  moradia: { label: "Moradia", hint: "Quanto do salário vai para morar, comparado à referência do grupo." },
  categorias: { label: "Gastos por categoria", hint: "Sua parte nas compras do cartão no mês, por categoria (mercado, comida, transporte…)." },
  proximos: { label: "Próximos meses", hint: "Sobra prevista para os próximos 6 meses, já contando parcelas e contas." },
  assinaturas: { label: "Assinaturas e parcelas", hint: "Cobranças recorrentes no cartão e parcelamentos ainda em aberto." },
  reserva: { label: "Reserva", hint: "A reserva geral ou um dos seus planejamentos: quanto já foi guardado e quanto falta." },
  oculto: { label: "Ocultar este espaço", hint: "O card some da visão geral." },
};

/**
 * O card Reserva pode mostrar um planejamento: guardado como "reserva:<id do plano>".
 * "reserva" sozinho é a reserva geral.
 */
export const RESERVE_PLAN = "reserva:";
export const reservePlanSlot = (planId: string) => `${RESERVE_PLAN}${planId}`;
export const RESERVE_PLAN_RE = /^reserva:[A-Za-z0-9_-]{1,40}$/;

/** O card de um valor guardado ("reserva:abc" -> "reserva"); null quando não é nenhum. */
export function widgetOf(s: string | undefined | null): DashWidget | null {
  if (!s) return null;
  if (RESERVE_PLAN_RE.test(s)) return "reserva";
  return (DASH_WIDGETS as readonly string[]).includes(s) ? (s as DashWidget) : null;
}

/** Plano escolhido para o card Reserva, quando houver. */
export function planOf(s: string | undefined | null): string | null {
  return s && RESERVE_PLAN_RE.test(s) ? s.slice(RESERVE_PLAN.length) : null;
}

/** Normaliza o que vem do banco: sempre dois itens válidos (o valor guardado, com o plano, se houver). */
export function dashSlots(v: readonly string[] | null | undefined): string[] {
  return [0, 1].map((i) => (widgetOf(v?.[i]) ? v![i] : DEFAULT_DASH_CARDS[i]));
}

/** Os dois cards da visão geral, sem o plano. */
export function dashCards(v: readonly string[] | null | undefined): DashWidget[] {
  return dashSlots(v).map((s) => widgetOf(s)!);
}
