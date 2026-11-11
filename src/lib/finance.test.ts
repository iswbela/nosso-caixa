import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, installmentFor, dashboard, balance, contactPart, receivables, type GroupData, type PurchaseIn } from "./finance.ts";

const M = 2026 * 12 + 11; // dez/2026

test("allocate não perde centavos", () => {
  const r = allocate(1000, new Map([["a", 1], ["b", 1], ["c", 1]]));
  assert.equal([...r.values()].reduce((a, b) => a + b, 0), 1000);
});

test("parcelas somam o total", () => {
  const p = { id: "p", cardId: "c", description: "", amount: 1000, installments: 3, firstMonth: M, recurring: false, endMonth: null, shared: false };
  const sum = [0, 1, 2].reduce((s, k) => s + (installmentFor(p, M + k)?.amount ?? 0), 0);
  assert.equal(sum, 1000);
  assert.equal(installmentFor(p, M + 3), null);
});

test("divisão proporcional e acerto entre membros", () => {
  const g: GroupData = {
    splitMode: "INCOME",
    housingTarget: 30,
    members: [
      { userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 50000 },
      { userId: "u2", name: "B", color: "#f00", sharePercent: 0, dailyBudget: 0 },
    ],
    incomes: [
      { id: "i1", userId: "u1", description: "Salário", amount: 600000, startMonth: M, endMonth: null },
      { id: "i2", userId: "u2", description: "Salário", amount: 400000, startMonth: M, endMonth: null },
    ],
    cards: [],
    purchases: [],
    bills: [
      { id: "b1", payerId: "u1", title: "Aluguel", amount: 300000, dueDay: 5, category: "MORADIA", shared: true, housing: true, estimated: false, icon: "key", note: null, startMonth: M, endMonth: null },
      { id: "b2", payerId: "u1", title: "Academia", amount: 10000, dueDay: 10, category: "PESSOAL", shared: false, housing: false, estimated: false, icon: "receipt", note: null, startMonth: M, endMonth: null },
    ],
    payments: [],
    settlements: [],
  };
  const d = dashboard(g, "u1", M, new Date(2026, 11, 1));
  assert.equal(d.divisao.total, 300000);
  assert.equal(d.saldo.casa, 180000);
  assert.equal(d.saldo.pessoais, 10000);
  assert.equal(d.saldo.sobra, 600000 - 180000 - 10000 - 50000);
  assert.deepEqual(d.divisao.transfers, [{ fromId: "u2", toId: "u1", amount: 120000, done: false }]);
  assert.equal(d.contas.total, 310000);
  assert.equal(d.moradia.mine.amount, 180000);
});

test("gasto dividido com pessoa de fora: parte dela e saldo de quem comprou", () => {
  const base = { cardId: "c1", installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false };
  const purchases: PurchaseIn[] = [
    { ...base, id: "p1", description: "Lanche", amount: 4700, contactId: "x", contactPercent: 50 },
    { ...base, id: "p2", description: "Farmácia", amount: 6000, contactId: "x", contactPercent: 100 },
    { ...base, id: "p3", description: "Tênis", amount: 60000, installments: 3, contactId: "y", contactPercent: 50 },
    { ...base, id: "p4", description: "Só meu", amount: 1000 },
  ];
  assert.equal(contactPart(purchases[0], 4700), 2350);
  assert.equal(contactPart(purchases[3], 1000), 0);

  const r = receivables(purchases, M);
  assert.equal(r.find((x) => x.contactId === "x")?.total, 2350 + 6000);
  assert.equal(r.find((x) => x.contactId === "y")?.total, 10000);
  assert.equal(receivables(purchases, M + 1).find((x) => x.contactId === "x"), undefined);
  assert.equal(receivables(purchases, M + 2).find((x) => x.contactId === "y")?.total, 10000);

  const g: GroupData = {
    splitMode: "EQUAL",
    housingTarget: 30,
    members: [{ userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 0 }],
    incomes: [{ id: "i1", userId: "u1", description: "Salário", amount: 500000, startMonth: M, endMonth: null }],
    cards: [{ id: "c1", ownerId: "u1", bank: "Banco", name: "", color: "#000", closingDay: 27, dueDay: 4, limit: 1000000, housing: false, archived: false }],
    purchases,
    bills: [],
    payments: [],
    settlements: [],
  };
  // fatura cheia: 4700 + 6000 + 20000 + 1000; pesa no mês só a parte de quem comprou
  assert.equal(balance(g, "u1", M).pessoais, 2350 + 0 + 10000 + 1000);
});
