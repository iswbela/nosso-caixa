import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estimateTermination,
  monthsBetween,
  noticeDaysFor,
  parseDate,
  thirteenthAvos,
  unemploymentParcels,
  unemploymentValue,
  vacationAvos,
  type TerminationInput,
} from "./termination.ts";
import { toMonth } from "./month.ts";

const d = parseDate;
const base: TerminationInput = {
  kind: "SEM_JUSTA_CAUSA",
  admission: "2023-03-01",
  termination: "2026-11-20",
  salary: 500000,
  noticePaid: true,
  vestedVacation: false,
  fgtsBalance: 1000000,
  fgtsAnniversary: false,
  unemployment: true,
  priorClaims: 0,
};
const byKey = (i: TerminationInput) => Object.fromEntries(estimateTermination(i).items.map((x) => [x.key, x]));

test("meses de contrato contam a fração de 15 dias", () => {
  assert.equal(monthsBetween(d("2026-01-01"), d("2026-01-31")), 1);
  assert.equal(monthsBetween(d("2026-01-01"), d("2026-03-14")), 2);
  assert.equal(monthsBetween(d("2026-01-01"), d("2026-03-15")), 3);
  assert.equal(monthsBetween(d("2026-01-31"), d("2026-02-27")), 1);
});

test("aviso prévio: 30 dias + 3 por ano, até 90", () => {
  assert.equal(noticeDaysFor(d("2026-01-10"), d("2026-11-20")), 30);
  assert.equal(noticeDaysFor(d("2023-03-01"), d("2026-11-20")), 39);
  assert.equal(noticeDaysFor(d("1990-01-01"), d("2026-11-20")), 90);
});

test("avos de 13º e de férias", () => {
  assert.equal(thirteenthAvos(d("2023-03-01"), d("2026-12-29")), 12);
  assert.equal(thirteenthAvos(d("2026-03-20"), d("2026-11-10")), 7); // mar tem 12 dias, nov 10: não contam
  assert.equal(vacationAvos(d("2023-03-01"), d("2026-11-20")), 9); // desde 01/03/2026
});

test("seguro-desemprego: faixas de 2026 e parcelas", () => {
  assert.equal(unemploymentValue(100000), 162100); // piso
  assert.equal(unemploymentValue(200000), 162100); // 80% = 1.600,00, abaixo do piso
  assert.equal(unemploymentValue(300000), Math.round(222217 * 0.8 + (300000 - 222217) * 0.5));
  assert.equal(unemploymentValue(370399), 251865);
  assert.equal(unemploymentValue(900000), 251865); // teto
  assert.equal(unemploymentParcels(11, 0), 0);
  assert.equal(unemploymentParcels(12, 0), 4);
  assert.equal(unemploymentParcels(30, 0), 5);
  assert.equal(unemploymentParcels(9, 1), 3);
  assert.equal(unemploymentParcels(6, 2), 3);
});

test("sem justa causa com aviso indenizado", () => {
  const r = estimateTermination(base);
  const x = byKey(base);
  assert.equal(r.noticeDays, 39);
  assert.equal(r.projectedEnd, "2026-12-29");
  assert.equal(x.saldo.amount, Math.round((500000 * 20) / 30));
  assert.equal(x.aviso.amount, Math.round((500000 * 39) / 30));
  assert.equal(x["13"].amount, 500000); // aviso projetado leva até dezembro: 12/12
  assert.equal(x.multa.amount, 400000);
  assert.equal(x.fgts.amount, 1000000);
  // pago em até 10 dias (30/11) → contas de dezembro
  const dez = toMonth(2026, 12);
  assert.equal(x.saldo.startMonth, dez);
  assert.equal(r.lastSalaryMonth, dez);
  // seguro: 1ª parcela ~37 dias depois (27/12) → contas de janeiro, 5 parcelas
  assert.equal(x.seguro.startMonth, dez + 1);
  assert.equal(x.seguro.endMonth, dez + 5);
  assert.equal(x.seguro.amount, 251865);
});

test("acordo: metade do aviso, multa de 20%, 80% do FGTS e sem seguro", () => {
  const x = byKey({ ...base, kind: "ACORDO" });
  assert.equal(x.aviso.amount, Math.round((500000 * 19) / 30));
  assert.equal(x.multa.amount, 200000);
  assert.equal(x.fgts.amount, 800000);
  assert.equal(x.seguro, undefined);
});

test("pedido de demissão e justa causa não têm FGTS, multa nem aviso", () => {
  const p = byKey({ ...base, kind: "PEDIDO" });
  assert.deepEqual(Object.keys(p).sort(), ["13", "ferias", "saldo"]);
  const j = byKey({ ...base, kind: "JUSTA_CAUSA", vestedVacation: true });
  assert.deepEqual(Object.keys(j).sort(), ["saldo", "vencidas"]);
});

test("saque-aniversário só recebe a multa; FGTS estimado sem saldo informado", () => {
  const x = byKey({ ...base, fgtsAnniversary: true, fgtsBalance: null });
  assert.equal(x.fgts, undefined);
  assert.ok(x.multa.amount > 0);
});

test("13º que a renda já conta é descontado", () => {
  const x = byKey({ ...base, thirteenthCounted: 300000 });
  assert.equal(x["13"].amount, 200000);
  const y = byKey({ ...base, thirteenthCounted: 900000 });
  assert.equal(y["13"], undefined);
});
