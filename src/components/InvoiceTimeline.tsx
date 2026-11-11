import Link from "next/link";
import { brl } from "@/lib/money";
import { monthKey, monthShortLabel } from "@/lib/month";

/**
 * Próximas faturas de um cartão: um bloco por mês, com a linha de tendência passando por todos.
 * O primeiro bloco é o mês em tela; clicar em outro leva a fatura daquele mês.
 */
export function InvoiceTimeline({ cardId, months, status }: { cardId: string; months: { month: number; total: number }[]; status: string }) {
  const max = Math.max(...months.map((u) => u.total), 0);
  // posição vertical do ponto, em % da altura do bloco
  const ys = months.map((u) => (max > 0 ? 38 + (1 - u.total / max) * 28 : 52));
  const r = (v: number) => Math.round(v * 10) / 10;
  return (
    <div className="inv-timeline">
      {months.map((u, k) => {
        const y = ys[k];
        const left = k === 0 ? y : (ys[k - 1] + y) / 2;
        const right = k === months.length - 1 ? y : (y + ys[k + 1]) / 2;
        const on = k === 0;
        return (
          <Link
            key={u.month}
            href={`/cartoes?card=${cardId}&m=${monthKey(u.month)}`}
            className={`inv-month ${on ? "on" : ""}`}
            aria-current={on ? "true" : undefined}
            aria-label={`Fatura de ${monthShortLabel(u.month)}: ${brl(u.total)}`}
          >
            {on && <span className="fill" style={{ clipPath: `polygon(0 ${r(left)}%, 50% ${r(y)}%, 100% ${r(right)}%, 100% 100%, 0 100%)` }} />}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={`0,${r(left)} 50,${r(y)} 100,${r(right)}`} vectorEffect="non-scaling-stroke" />
            </svg>
            <span className="dot" style={{ top: `${r(y)}%` }} />
            <span className="head">
              <span className="m">{monthShortLabel(u.month)}</span>
              {on && <span className={`pill ${status === "Paga" ? "green" : status === "Aberta" ? "blue" : "amber"}`}>{status}</span>}
            </span>
            <span className="v">{brl(u.total)}</span>
          </Link>
        );
      })}
    </div>
  );
}
