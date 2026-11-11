import { test } from "node:test";
import assert from "node:assert/strict";
import type { GroupData } from "./finance.ts";
import { toMonth } from "./month.ts";
import { basisMonth, cardParts, invoiceClosed, monthlyToGoal, planChanges, projectPlan, snapshotOf, spendHints, type BasisMonth } from "./plan.ts";

const NOV = toMonth(2026, 11);
const today = new Date(2026, 10, 11); // 11/nov/2026

function group(): GroupData {
  return {
    splitMode: "EQUAL",
    housingTarget: 30,
    members: [
      { userId: "a", name: "A", color: "#000000", sharePercent: 0, dailyBudget: 50000 },
      { userId: "b", name: "B", color: "#000000", sharePercent: 0, dailyBudget: 0 },
    ],
    incomes: [
      { id: "i1", userId: "a", description: "Salário", amount: 800000, startMonth: NOV - 12, endMonth: null, thirteenth: true, thirteenthMode: "DECEMBER" },
      { id: "i2", userId: "b", description: "Salário", amount: 400000, startMonth: NOV - 12, endMonth: null },
    ],
    cards: [{ id: "c1", ownerId: "a", bank: "Nu", name: "", color: "#000000", closingDay: 27, dueDay: 4, limit: 1000000, housing: false, archived: false }],
    purchases: [
      { id: "p1", cardId: "c1", description: "Geladeira", amount: 300000, installments: 3, firstMonth: NOV, recurring: false, endMonth: null, shared: false },
      { id: "p2", cardId: "c1", description: "Streaming", amount: 5000, installments: 1, firstMonth: NOV - 3, recurring: true, endMonth: null, shared: false },
      { id: "p3", cardId: "c1", description: "Mercado", amount: 60000, installments: 1, firstMonth: NOV, recurring: false, endMonth: null, shared: true },
      { id: "p4", cardId: "c1", description: "Jantar com a Maria", amount: 20000, installments: 1, firstMonth: NOV, recurring: false, endMonth: null, shared: false, contactId: "x", contactPercent: 50 },
    ],
    bills: [
      { id: "b1", payerId: "a", title: "Aluguel", amount: 200000, dueDay: 5, category: "MORADIA", shared: true, housing: true, estimated: false, icon: "home", note: null, startMonth: NOV - 12, endMonth: null },
      { id: "b2", payerId: "b", title: "Academia", amount: 10000, dueDay: 10, category: "PESSOAL", shared: false, housing: false, estimated: false, icon: "heart", note: null, startMonth: NOV - 12, endMonth: null },
    ],
    payments: [],
    settlements: [],
  };
}

test("cardParts separa compras novas de parcelas e assinaturas", () => {
  const g = group();
  // novembro: 1ª parcela da geladeira (1000) + assinatura (50) + metade do mercado (300) + jantar inteiro (200),
  // do qual a Maria devolve 100
  assert.deepEqual(cardParts(g, "a", NOV), { total: 155000, others: 10000, fresh: 140000 });
  // quem não é dono do cartão só carrega a parte dele nas compras do grupo
  assert.deepEqual(cardParts(g, "b", NOV), { total: 30000, others: 0, fresh: 30000 });
  // dezembro: 2ª parcela e assinatura, nada novo
  assert.deepEqual(cardParts(g, "a", NOV + 1), { total: 105000, others: 0, fresh: 0 });
});

test("basisMonth do grupo soma todos os membros e separa a parte de quem é de fora", () => {
  const g = group();
  const b = basisMonth(g, ["a", "b"], NOV, today);
  assert.equal(b.income, 1200000);
  assert.equal(b.cards, 185000); // a fatura inteira
  assert.equal(b.others, 10000); // os 100 que a Maria devolve
  assert.equal(b.bills, 210000);
  assert.equal(b.fresh, 170000);
  // o 13º entra nas contas do mês seguinte ao recebimento (janeiro)
  assert.equal(basisMonth(g, ["a", "b"], NOV + 1, today).income, 1200000);
  assert.equal(basisMonth(g, ["a", "b"], NOV + 2, today).income, 2000000);
  // só para "a": metade do aluguel
  assert.equal(basisMonth(g, ["a"], NOV, today).bills, 100000);
});

test("invoiceClosed: cartão que fecha depois do vencimento fecha no mês anterior", () => {
  const card = { closingDay: 27, dueDay: 4 };
  assert.equal(invoiceClosed(card, NOV, today), true); // fechou em 27/out
  assert.equal(invoiceClosed(card, NOV + 1, today), false); // fecha em 27/nov
  assert.equal(basisMonth(group(), ["a"], NOV, today).closed, true);
  assert.equal(basisMonth(group(), ["a"], NOV + 1, today).closed, false);
});

const flat = (month: number, over: Partial<BasisMonth> = {}): BasisMonth => ({ month, income: 1000000, bills: 300000, cards: 100000, others: 0, fresh: 0, closed: false, ...over });

test("projectPlan acumula o saldo e separa o que é provável", () => {
  const basis = [flat(NOV, { closed: true, fresh: 80000 }), flat(NOV + 1), flat(NOV + 2)];
  const p = projectPlan(basis, {
    startMonth: NOV,
    targetMonth: NOV + 2,
    cost: 1000000,
    saved: 500000,
    monthlySpend: 200000,
    extras: [
      { id: "1", label: "Ações", amount: 600000, month: NOV + 1, certain: true },
      { id: "2", label: "Carro", amount: 3800000, month: NOV + 2, certain: false },
      { id: "3", label: "Fora do prazo", amount: 999999, month: NOV + 9, certain: true },
    ],
    oneOffs: [{ id: "1", label: "Natal", amount: 150000, month: NOV + 1 }],
  });
  // nov fechado: sem estimativa. dez e jan: estimativa cheia.
  assert.deepEqual(p.months.map((m) => m.estimate), [0, 200000, 200000]);
  assert.deepEqual(p.months.map((m) => m.balance), [1100000, 1950000, 2350000]);
  assert.equal(p.certain, 2350000);
  assert.equal(p.withLikely, 6150000);
  assert.equal(p.months[1].likely, 0);
  assert.equal(p.months[2].likely, 3800000);
  assert.equal(p.totals.extraCertain, 600000);
});

test("projectPlan: com a fatura aberta vale o maior entre a estimativa e o que já foi comprado", () => {
  const answers = { startMonth: NOV, targetMonth: NOV, cost: null, saved: 0, monthlySpend: 200000, extras: [], oneOffs: [] };
  // já comprou 500 dos 2.000 estimados: faltam 1.500
  assert.equal(projectPlan([flat(NOV, { cards: 150000, fresh: 50000 })], answers).months[0].estimate, 150000);
  // passou da estimativa: vale o real, sem contar duas vezes
  assert.equal(projectPlan([flat(NOV, { cards: 400000, fresh: 300000 })], answers).months[0].estimate, 0);
  assert.equal(projectPlan([flat(NOV, { cards: 400000, fresh: 300000 })], answers).certain, 300000);
});

test("spendHints usa os meses fechados anteriores", () => {
  const basis = [1, 2, 3, 4].map((k) => flat(NOV - k, { fresh: k * 100000 }));
  assert.deepEqual(spendHints(basis, NOV), { average: 200000, lowest: 100000 });
  assert.deepEqual(spendHints([], NOV), { average: 0, lowest: 0 });
});

test("monthlyToGoal divide o que falta pelos meses até o alvo", () => {
  assert.equal(monthlyToGoal(3000000, 830000, NOV, NOV + 8), 271250);
  assert.equal(monthlyToGoal(100000, 150000, NOV, NOV + 8), 0);
  assert.equal(monthlyToGoal(100000, 0, NOV, NOV), 100000);
});

test("planChanges aponta os meses em que a fatura mudou", () => {
  const answers = { startMonth: NOV, targetMonth: NOV + 1, cost: null, saved: 0, monthlySpend: 0, extras: [], oneOffs: [] };
  const before = snapshotOf(projectPlan([flat(NOV), flat(NOV + 1)], answers));
  const after = snapshotOf(projectPlan([flat(NOV, { cards: 132000 }), flat(NOV + 1)], answers));
  assert.equal(planChanges(before, before), null);
  assert.equal(planChanges(null, after), null);
  assert.deepEqual(planChanges(before, after), { from: 1200000, to: 1168000, cards: [{ month: NOV, delta: 32000 }] });
});

test("projectPlan soma como a receber a parte de quem é de fora, sem contar duas vezes", () => {
  const answers = { startMonth: NOV, targetMonth: NOV, cost: null, saved: 0, monthlySpend: 0, extras: [], oneOffs: [] };
  const p = projectPlan([flat(NOV, { cards: 150000, others: 50000 })], answers);
  assert.equal(p.totals.cards, 150000);
  assert.equal(p.totals.others, 50000);
  // 10.000 de salário − 3.000 de contas − 1.500 de fatura + 500 a receber
  assert.equal(p.certain, 600000);
  // a fatura guardada para comparar continua líquida
  assert.deepEqual(snapshotOf(p).cards, { [String(NOV)]: 100000 });
});

test("lançamento fora da fatura só entra como a receber", () => {
  const g = group();
  g.purchases.push({ id: "p5", cardId: "c1", description: "Uber da Maria", amount: 3000, installments: 1, firstMonth: NOV, recurring: false, endMonth: null, shared: false, contactId: "x", contactPercent: 100, offInvoice: true });
  const b = basisMonth(g, ["a"], NOV, today);
  const before = basisMonth(group(), ["a"], NOV, today);
  assert.equal(b.cards, before.cards); // a fatura não muda
  assert.equal(b.others, before.others + 3000);
  assert.equal(b.bills, before.bills);
});
