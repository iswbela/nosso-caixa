import { test } from "node:test";
import assert from "node:assert/strict";
import { personTotals, remaining } from "./person-invoice.ts";

test("personTotals: o valor já pago aparece negativo e é abatido", () => {
  assert.deepEqual(personTotals("Maria", 150000, 120000, 90000), [
    { label: "Total na fatura", value: "R$ 1.500,00" },
    { label: "Maria deve", value: "R$ 1.200,00" },
    { label: "Já pago", value: "-R$ 900,00", tone: "paid" },
    { label: "Falta pagar", value: "R$ 300,00" },
  ]);
});

test("personTotals: sem valor pago, o resumo não muda", () => {
  assert.deepEqual(
    personTotals("Maria", 150000, 120000, 0).map((t) => t.label),
    ["Total na fatura", "Maria deve"],
  );
});

test("remaining: pagou tudo zera, pagou a mais vira crédito", () => {
  assert.deepEqual(remaining(120000, 120000), { label: "Falta pagar", amount: 0 });
  assert.deepEqual(remaining(120000, 130000), { label: "Crédito", amount: 10000 });
});
