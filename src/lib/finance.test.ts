import { cardSummary, invoiceTotal, offInvoiceItems, ownCost } from "./finance.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, contactSplit, division, involvesContact, memberPart, splitParts, autoTrackingStart, isTracked, trackingStartOf, installmentFor, dashboard, balance, contactPart, receivables, incomeOf, shareFractions, type GroupData, type IncomeIn, type PurchaseIn } from "./finance.ts";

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

test("lançamento fora da fatura: não muda a fatura nem o limite, mas conta no que a pessoa deve", () => {
  const base = { cardId: "c1", installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false };
  const statement: PurchaseIn[] = [
    { ...base, id: "s1", description: "Mercado", amount: 30000 },
    { ...base, id: "s2", description: "Lanche", amount: 4700, ...contactSplit("x", 100) },
    { ...base, id: "s3", description: "Tênis", amount: 60000, installments: 3 },
  ];
  // parte da pessoa dentro do "Mercado" e de uma parcela do "Tênis": só controle
  const control: PurchaseIn[] = [
    { ...base, id: "k1", description: "Itens dela no mercado", amount: 6000, ...contactSplit("x", 100), offInvoice: true },
    { ...base, id: "k2", description: "Meia do tênis", amount: 30000, installments: 3, ...contactSplit("x", 100), offInvoice: true },
  ];
  const card = { id: "c1", ownerId: "u1", bank: "Banco", name: "", color: "#000", closingDay: 27, dueDay: 4, limit: 1000000, housing: false, archived: false };
  const g = (purchases: PurchaseIn[]): GroupData => ({
    splitMode: "EQUAL",
    housingTarget: 30,
    members: [{ userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 0 }],
    incomes: [{ id: "i1", userId: "u1", description: "Salário", amount: 500000, startMonth: M, endMonth: null }],
    cards: [card],
    purchases,
    bills: [],
    payments: [],
    settlements: [],
  });
  const all = [...statement, ...control];

  // a fatura continua com o valor da planilha, em todos os meses
  for (const k of [0, 1, 2]) assert.equal(invoiceTotal("c1", all, M + k), invoiceTotal("c1", statement, M + k));
  assert.equal(invoiceTotal("c1", all, M), 30000 + 4700 + 20000);
  assert.deepEqual(offInvoiceItems("c1", all, M).map((i) => i.purchase.id), ["k1", "k2"]);

  const before = cardSummary(card, statement, [], M);
  const after = cardSummary(card, all, [], M);
  assert.equal(after.invoice, before.invoice);
  assert.equal(after.freeLimit, before.freeLimit);
  assert.equal(dashboard(g(all), "u1", M).contas.total, dashboard(g(statement), "u1", M).contas.total);

  // a pessoa deve o que está na fatura (4700) mais os lançamentos de controle (6000 + parcela de 10000)
  assert.equal(receivables(all, M).find((r) => r.contactId === "x")?.total, 4700 + 6000 + 10000);
  assert.equal(receivables(all, M + 1).find((r) => r.contactId === "x")?.total, 10000);

  // e esse valor volta para quem comprou: pesa menos no mês
  assert.equal(ownCost(control[0], 6000), -6000);
  assert.equal(balance(g(statement), "u1", M).pessoais, 30000 + 0 + 20000);
  assert.equal(balance(g(all), "u1", M).pessoais, 30000 + 0 + 20000 - 6000 - 10000);
});

test("gasto dividido com pessoa de fora: parte dela e saldo de quem comprou", () => {
  const base = { cardId: "c1", installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false };
  const purchases: PurchaseIn[] = [
    { ...base, id: "p1", description: "Lanche", amount: 4700, ...contactSplit("x", 50) },
    { ...base, id: "p2", description: "Farmácia", amount: 6000, ...contactSplit("x", 100) },
    { ...base, id: "p3", description: "Tênis", amount: 60000, installments: 3, ...contactSplit("y", 50) },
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

test("décimo terceiro recebido em dezembro entra nas contas de janeiro (meses seguem a fatura)", () => {
  const jan = M + 1;
  const inc: IncomeIn[] = [
    { id: "i", userId: "u", description: "Salário", amount: 500001, startMonth: M - 12, endMonth: null, thirteenth: true, thirteenthMode: "DECEMBER" },
  ];
  assert.equal(incomeOf("u", inc, M - 1), 500001);
  assert.equal(incomeOf("u", inc, M), 500001);
  assert.equal(incomeOf("u", inc, jan), 1000002);
  assert.equal(incomeOf("u", inc, jan + 1), 500001);
});

test("décimo terceiro em duas parcelas: 1,5x nas contas de dezembro e de janeiro, somando um salário exato", () => {
  const jan = M + 1;
  const inc: IncomeIn[] = [
    { id: "i", userId: "u", description: "Salário", amount: 500001, startMonth: M - 12, endMonth: null, thirteenth: true, thirteenthMode: "SPLIT" },
  ];
  assert.equal(incomeOf("u", inc, M - 1), 500001);
  assert.equal(incomeOf("u", inc, M), 500001 + 250000);
  assert.equal(incomeOf("u", inc, jan), 500001 + 250001);
  assert.equal(incomeOf("u", inc, M) + incomeOf("u", inc, jan), 500001 * 3);
  assert.equal(incomeOf("u", inc, jan + 1), 500001);
});

test("décimo terceiro desmarcado ou renda inativa não somam nada", () => {
  const inc: IncomeIn[] = [
    { id: "a", userId: "u", description: "Freela", amount: 100000, startMonth: M - 12, endMonth: null, thirteenth: false, thirteenthMode: "DECEMBER" },
    { id: "b", userId: "u", description: "Antigo", amount: 300000, startMonth: M - 24, endMonth: M - 2, thirteenth: true, thirteenthMode: "DECEMBER" },
  ];
  assert.equal(incomeOf("u", inc, M + 1), 100000);
});

test("décimo terceiro entra no saldo e na divisão proporcional", () => {
  const g: GroupData = {
    splitMode: "INCOME",
    housingTarget: 30,
    members: [
      { userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 0 },
      { userId: "u2", name: "B", color: "#f00", sharePercent: 0, dailyBudget: 0 },
    ],
    incomes: [
      { id: "i1", userId: "u1", description: "Salário", amount: 400000, startMonth: M - 12, endMonth: null, thirteenth: true, thirteenthMode: "DECEMBER" },
      { id: "i2", userId: "u2", description: "Salário", amount: 400000, startMonth: M - 12, endMonth: null },
    ],
    cards: [],
    purchases: [],
    bills: [],
    payments: [],
    settlements: [],
  };
  assert.equal(balance(g, "u1", M + 1).salary, 800000);
  assert.equal(balance(g, "u1", M).salary, 400000);
  const fr = shareFractions(g, M + 1);
  assert.ok(Math.abs((fr.get("u1") ?? 0) - 2 / 3) < 1e-9);
});

test("início do acompanhamento: o mais cedo entre a 1ª fatura importada e a entrada no grupo", () => {
  assert.equal(autoTrackingStart(M, []), M);
  assert.equal(autoTrackingStart(M, [M - 3, M - 1]), M - 3);
  assert.equal(autoTrackingStart(M - 2, [M + 1]), M - 2);
});

test("meses antes do início do acompanhamento ficam marcados como não acompanhados", () => {
  const g: GroupData = {
    splitMode: "EQUAL",
    housingTarget: 30,
    members: [
      { userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 0, trackingStart: M - 2 },
      { userId: "u2", name: "B", color: "#f00", sharePercent: 0, dailyBudget: 0, trackingStart: M },
      { userId: "u3", name: "C", color: "#0f0", sharePercent: 0, dailyBudget: 0 },
    ],
    incomes: [{ id: "i1", userId: "u1", description: "Salário", amount: 500000, startMonth: M - 12, endMonth: null }],
    cards: [],
    purchases: [],
    bills: [],
    payments: [],
    settlements: [],
  };
  // antes do início, a renda continua conhecida, mas o mês não entra nas contas
  assert.equal(balance(g, "u1", M - 3).tracked, false);
  assert.equal(balance(g, "u1", M - 3).salary, 500000);
  assert.equal(balance(g, "u1", M - 2).tracked, true);
  assert.equal(isTracked(g, "u3", M - 60), true);
  // para o grupo, só quando todos já começaram
  assert.equal(isTracked(g, ["u1", "u2"], M - 1), false);
  assert.equal(isTracked(g, ["u1", "u2"], M), true);
  assert.equal(trackingStartOf(g, "u3"), null);
  assert.equal(dashboard(g, "u1", M - 3).saldo.since, M - 2);
});

test("entradas fora da divisão contam na renda mas não no peso de cada um", () => {
  const g = {
    splitMode: "INCOME" as const,
    members: [
      { userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 0 },
      { userId: "u2", name: "B", color: "#f00", sharePercent: 0, dailyBudget: 0 },
    ],
    incomes: [
      { id: "i1", userId: "u1", description: "Salário", amount: 500000, startMonth: M, endMonth: null },
      { id: "i2", userId: "u2", description: "Salário", amount: 500000, startMonth: M, endMonth: null },
      { id: "i3", userId: "u2", description: "Saque do FGTS", amount: 3000000, startMonth: M, endMonth: M, excludeFromSplit: true },
    ] satisfies IncomeIn[],
  };
  assert.equal(incomeOf("u2", g.incomes, M), 3500000);
  assert.equal(shareFractions(g, M).get("u1"), 0.5);
});

// ---------------------------------------------------------------- compra dividida entre várias pessoas

const buy = (over: Partial<PurchaseIn>): PurchaseIn => ({
  id: "p",
  cardId: "c1",
  description: "Compra",
  amount: 18640,
  installments: 1,
  firstMonth: M,
  recurring: false,
  endMonth: null,
  shared: false,
  ...over,
});
const c = (contactId: string, weight = 1, amount = 0) => ({ contactId, userId: null, weight, amount });
const u = (userId: string, weight = 1, amount = 0) => ({ contactId: null, userId, weight, amount });

test("partes iguais entre três: nenhum centavo se perde e quem pagou fica com o resto", () => {
  const p = buy({ splits: [c("x"), c("y")] });
  const parts = splitParts(p, 18640);
  assert.equal(parts.contacts.get("x"), 6214);
  assert.equal(parts.contacts.get("y"), 6213);
  assert.equal(parts.owner, 6213);
  assert.equal(contactPart(p, 18640), 6214 + 6213);
  assert.equal(contactPart(p, 18640, "y"), 6213);
  assert.equal(ownCost(p, 18640), 6213);
  assert.equal(involvesContact(p, "y"), true);
  assert.equal(involvesContact(p, "z"), false);
});

test("meio a meio de valor ímpar deixa o centavo a mais para a outra pessoa, como antes", () => {
  assert.equal(contactPart(buy({ amount: 101, ...contactSplit("x", 50) }), 101), 51);
  assert.equal(contactPart(buy({ amount: 101, ...contactSplit("x", 100) }), 101), 101);
});

test("cotas e valores fixos", () => {
  const shares = buy({ amount: 9000, splitMode: "SHARES", ownerWeight: 1, splits: [c("x", 2)] });
  assert.equal(contactPart(shares, 9000), 6000);
  assert.equal(ownCost(shares, 9000), 3000);
  // ninguém com cotas: a compra volta toda para quem pagou
  assert.equal(ownCost(buy({ amount: 9000, splitMode: "SHARES", ownerWeight: 0, splits: [c("x", 0)] }), 9000), 9000);

  const values = buy({ amount: 10000, splitMode: "VALUES", splits: [c("x", 1, 2500), c("y", 1, 1000)] });
  assert.equal(contactPart(values, 10000, "x"), 2500);
  assert.equal(contactPart(values, 10000, "y"), 1000);
  assert.equal(ownCost(values, 10000), 6500);
  // parcelada: cada parcela é dividida na mesma proporção dos valores da compra inteira
  const inst = buy({ amount: 30000, installments: 3, splitMode: "VALUES", splits: [c("x", 1, 15000)] });
  assert.equal(contactPart(inst, 10000), 5000);
  assert.deepEqual(receivables([inst], M + 1)[0].total, 5000);
});

test("compra dividida com alguém do grupo entra no acerto da casa, junto com a regra", () => {
  const g: GroupData = {
    splitMode: "EQUAL",
    housingTarget: 30,
    members: [
      { userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 0 },
      { userId: "u2", name: "B", color: "#f00", sharePercent: 0, dailyBudget: 0 },
    ],
    incomes: [
      { id: "i1", userId: "u1", description: "Salário", amount: 500000, startMonth: M, endMonth: null },
      { id: "i2", userId: "u2", description: "Salário", amount: 500000, startMonth: M, endMonth: null },
    ],
    cards: [{ id: "c1", ownerId: "u1", bank: "Banco", name: "Cartão", color: "#000", closingDay: 27, dueDay: 4, limit: 1000000, housing: false, archived: false }],
    purchases: [buy({ amount: 30000, splits: [u("u2")] })],
    bills: [{ id: "b1", payerId: "u2", title: "Luz", amount: 20000, dueDay: 5, category: "CASA", shared: true, housing: false, estimated: false, icon: "bolt", note: null, startMonth: M, endMonth: null }],
    payments: [],
    settlements: [],
  };
  assert.equal(memberPart(g.purchases[0], 30000, "u2"), 15000);
  const div = division(g, M);
  const card = div.items.find((i) => i.key === "card:c1");
  assert.equal(card?.amount, 15000);
  assert.equal(card?.rule, 0);
  assert.deepEqual(card?.direct, { u2: 15000 });
  assert.equal(div.total, 35000);
  assert.equal(div.fair.get("u1"), 10000);
  assert.equal(div.fair.get("u2"), 25000);
  // B pagou a luz (20.000) e deve metade dela (10.000) e a parte da compra (15.000): devolve 5.000
  assert.deepEqual(div.transfers, [{ fromId: "u2", toId: "u1", amount: 5000, done: false }]);
  // no saldo de cada um: A fica só com a parte dele da compra; B leva a dele na casa
  assert.equal(balance(g, "u1", M).pessoais, 15000);
  assert.equal(balance(g, "u2", M).casa, 25000);
});
