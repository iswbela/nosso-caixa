"use client";

import { monthShortLabel } from "@/lib/month";

/** "R$ 85.700" (sem centavos, para caber no gráfico) */
export const brl0 = (cents: number) => `${cents < 0 ? "− " : ""}R$ ${Math.round(Math.abs(cents) / 100).toLocaleString("pt-BR")}`;

export interface ChartCol {
  month: number;
  /** parte certa da barra */
  value: number;
  /** parte provável, desenhada tracejada em cima */
  likely?: number;
  /** linha pequena abaixo do mês (ex.: "fatura real 4.820") */
  sub?: string;
  /** destaque verde abaixo (ex.: "+ carro") */
  note?: string;
  /** marca azul abaixo (ex.: "mês do plano") */
  tag?: string;
}

const H = 170;

/** Barras por mês, no estilo do planejamento: a selecionada em azul forte, com o valor em cima. */
export function PlanChart({
  cols,
  selected,
  onSelect,
  goal,
}: {
  cols: ChartCol[];
  selected?: number;
  onSelect?: (month: number) => void;
  goal?: { value: number; label: string } | null;
}) {
  const max = Math.max(1, goal?.value ?? 0, ...cols.map((c) => Math.max(0, c.value) + (c.likely ?? 0)));
  const px = (v: number) => Math.round((v / max) * H);
  return (
    <div className="plan-chart-wrap">
      <div className="plan-chart-in">
        <div className="plan-chart">
          {cols.map((c) => {
            const on = c.month === selected;
            const total = c.value + (c.likely ?? 0);
            return (
              <button
                key={c.month}
                type="button"
                className={`plan-col${on ? " on" : ""}${c.value < 0 ? " neg" : ""}`}
                onClick={() => onSelect?.(c.month)}
                disabled={!onSelect}
                aria-pressed={onSelect ? on : undefined}
                aria-label={`${monthShortLabel(c.month)}: ${brl0(total)}`}
              >
                <span className="val">{brl0(total)}</span>
                <span className="bars">
                  {(c.likely ?? 0) > 0 && <span className="seg likely" style={{ height: Math.max(8, px(c.likely ?? 0)) }} />}
                  <span className="seg" style={{ height: Math.max(8, px(Math.max(0, c.value))) }} />
                </span>
              </button>
            );
          })}
          {goal && goal.value > 0 && (
            <div className="plan-goal" style={{ bottom: px(goal.value) }}>
              <span>{goal.label}</span>
            </div>
          )}
        </div>
        <div className="plan-chart-labels">
          {cols.map((c) => (
            <div key={c.month} className={c.month === selected ? "on" : ""}>
              <span className="m">{monthShortLabel(c.month)}</span>
              {c.sub != null && <small>{c.sub}</small>}
              {c.tag && <small className="b">{c.tag}</small>}
              {c.note && <small className="g">{c.note}</small>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
