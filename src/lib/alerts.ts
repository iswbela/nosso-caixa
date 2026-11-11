/** Alertas de gastos futuros: só avisos, nunca entram nas contas. */

export interface AlertIn {
  id: string;
  message: string;
  amount: number;
  dueDate: Date | null;
  resolvedAt: Date | null;
}

/**
 * Dias até a data limite (negativo = vencido), ou null quando não há data.
 * A data limite é guardada ao meio-dia UTC, então vale o dia UTC; "hoje" é o dia local, como no resto do app.
 */
export function alertDays(dueDate: Date | null, today: Date): number | null {
  if (!dueDate) return null;
  const due = Date.UTC(dueDate.getUTCFullYear(), dueDate.getUTCMonth(), dueDate.getUTCDate());
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86400000);
}

/** Texto do prazo, igual ao das contas: "Vence em 3 dia(s)", "Vence hoje", "Vencido há 2 dia(s)". */
export function alertDueLabel(days: number | null): string {
  if (days == null) return "Sem data limite";
  if (days < 0) return `Vencido há ${-days} dia(s)`;
  if (days === 0) return "Vence hoje";
  return `Vence em ${days} dia(s)`;
}

/** Alertas pendentes para o sino: vencidos primeiro, depois os mais próximos, e os sem data por último. */
export function pendingAlerts(alerts: AlertIn[], today: Date) {
  return alerts
    .filter((a) => !a.resolvedAt)
    .map((a) => ({ id: a.id, message: a.message, amount: a.amount, dueDate: a.dueDate, days: alertDays(a.dueDate, today) }))
    .sort((a, b) => (a.days ?? Infinity) - (b.days ?? Infinity));
}
