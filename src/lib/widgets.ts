// Cards personalizáveis da visão geral (os dois espaços que antes eram fixos em "Divisão da casa" e "Moradia").

export const DASH_WIDGETS = ["divisao", "moradia", "categorias", "proximos", "assinaturas", "reserva", "oculto"] as const;
export type DashWidget = (typeof DASH_WIDGETS)[number];

export const DEFAULT_DASH_CARDS: DashWidget[] = ["divisao", "moradia"];

export const WIDGET_INFO: Record<DashWidget, { label: string; hint: string }> = {
  divisao: { label: "Divisão da casa", hint: "Quem pagou cada conta compartilhada e quem deve devolver quanto." },
  moradia: { label: "Moradia", hint: "Quanto do salário vai para morar, comparado à referência do grupo." },
  categorias: { label: "Gastos por categoria", hint: "Para onde vai o seu dinheiro no mês: contas por categoria, cartões e dia a dia." },
  proximos: { label: "Próximos meses", hint: "Sobra prevista para os próximos 6 meses, já contando parcelas e contas." },
  assinaturas: { label: "Assinaturas e parcelas", hint: "Cobranças recorrentes no cartão e parcelamentos ainda em aberto." },
  reserva: { label: "Reserva", hint: "Quanto já foi guardado e quanto falta para a meta." },
  oculto: { label: "Ocultar este espaço", hint: "O card some da visão geral." },
};

/** Normaliza o que vem do banco: sempre dois itens válidos. */
export function dashCards(v: readonly string[] | null | undefined): DashWidget[] {
  const ok = (s: string | undefined): s is DashWidget => !!s && (DASH_WIDGETS as readonly string[]).includes(s);
  return [0, 1].map((i) => (ok(v?.[i]) ? (v![i] as DashWidget) : DEFAULT_DASH_CARDS[i]));
}
