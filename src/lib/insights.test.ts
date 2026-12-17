import { test } from "node:test";
import assert from "node:assert/strict";
import type { GroupData } from "./finance.ts";
import { commitments, outlook } from "./insights.ts";
import { dashCards, dashSlots, planOf } from "./widgets.ts";

const M = 2026 * 12 + 11; // dez/2026

// Pessoa que mora sozinha: sem contas compartilhadas, um cartão com assinatura e uma compra parcelada.
const solo: GroupData = {
  splitMode: "INCOME",
  housingTarget: 30,
  members: [{ userId: "u1", name: "A", color: "#00f", sharePercent: 0, dailyBudget: 40000 }],
  incomes: [{ id: "i1", userId: "u1", description: "Salário", amount: 500000, startMonth: M, endMonth: null }],
  cards: [{ id: "c1", ownerId: "u1", bank: "Nu", name: "", color: "#000", closingDay: 1, dueDay: 10, limit: 1000000, housing: false, archived: false }],
  purchases: [
    { id: "p1", cardId: "c1", description: "Streaming", amount: 4000, installments: 1, firstMonth: M - 3, recurring: true, endMonth: null, shared: false },
    { id: "p2", cardId: "c1", description: "Notebook", amount: 300000, installments: 3, firstMonth: M, recurring: false, endMonth: null, shared: false },
  ],
  bills: [
    { id: "b1", payerId: "u1", title: "Academia", amount: 10000, dueDay: 10, category: "SAUDE", shared: false, housing: false, estimated: false, icon: "heart", note: null, startMonth: M, endMonth: null },
  ],
  payments: [],
  settlements: [],
};

test("assinaturas e parcelas em aberto", () => {
  const v = commitments(solo, "u1", M);
  assert.equal(v.subscriptionsTotal, 4000);
  assert.equal(v.installmentsTotal, 100000);
  assert.equal(v.installments[0].lastMonth, M + 2);
  assert.equal(v.remaining, 200000);
  assert.equal(commitments(solo, "u1", M + 2).remaining, 0);
});

test("próximos meses acompanham o fim das parcelas", () => {
  const o = outlook(solo, "u1", M, 4);
  assert.deepEqual(
    o.map((r) => r.sobra),
    [500000 - 154000, 500000 - 154000, 500000 - 154000, 500000 - 54000],
  );
});

test("preferência de cards inválida volta ao padrão", () => {
  assert.deepEqual(dashCards(undefined), ["divisao", "moradia"]);
  assert.deepEqual(dashCards(["reserva", "xpto"]), ["reserva", "moradia"]);
});

test("card Reserva pode mostrar um planejamento", () => {
  assert.deepEqual(dashSlots(["reserva:cm1abc", "reserva"]), ["reserva:cm1abc", "reserva"]);
  assert.deepEqual(dashCards(["reserva:cm1abc", "reserva"]), ["reserva", "reserva"]);
  assert.equal(planOf("reserva:cm1abc"), "cm1abc");
  assert.equal(planOf("reserva"), null);
  // id estranho não passa: volta ao padrão do espaço
  assert.deepEqual(dashSlots(["reserva:a b", "categorias"]), ["divisao", "categorias"]);
});

test("compras por categoria: parte de quem está logado ou fatura inteira", async () => {
  const { purchasesByCategory } = await import("./insights.ts");
  const g = {
    ...solo,
    purchases: [
      { id: "p1", cardId: solo.cards[0].id, description: "Araujo Loja", amount: 3000, installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false },
      { id: "p2", cardId: solo.cards[0].id, description: "Paypal*Pp*", amount: 1000, installments: 2, firstMonth: M, recurring: false, endMonth: null, shared: false },
      { id: "p3", cardId: solo.cards[0].id, description: "Renner", amount: 4000, installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false, category: "EMERGENCIA" },
    ],
  };
  const r = purchasesByCategory(g, "u1", M, [{ keyword: "paypal", category: "LAZER" }], "invoice");
  assert.deepEqual(r.items, [
    { key: "EMERGENCIA", amount: 4000, subs: [] },
    { key: "FARMACIA", amount: 3000, subs: [] },
    { key: "LAZER", amount: 500, subs: [] },
  ]);
  assert.equal(r.total, 7500);
});

test("compras por categoria trazem o detalhe das subcategorias", async () => {
  const { purchasesByCategory } = await import("./insights.ts");
  const card = solo.cards[0].id;
  const g = {
    ...solo,
    purchases: [
      // palavra-chave do grupo com subcategoria
      { id: "p1", cardId: card, description: "Estapar Shopping Del Rey", amount: 1500, installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false },
      // escolhida só para a compra
      { id: "p2", cardId: card, description: "Multiplan Diamond", amount: 2000, installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false, category: "CARRO", subcategoryId: "est" },
      // mesma categoria, sem subcategoria
      { id: "p3", cardId: card, description: "Posto Ipiranga", amount: 20000, installments: 1, firstMonth: M, recurring: false, endMonth: null, shared: false },
    ],
  };
  const r = purchasesByCategory(g, "u1", M, [{ keyword: "estapar", category: "CARRO", subcategoryId: "est" }], "mine");
  assert.deepEqual(r.items, [{ key: "CARRO", amount: 23500, subs: [{ id: "est", amount: 3500 }] }]);
  assert.deepEqual(
    r.rows.map((x) => x.subcategoryId),
    ["est", "est", null],
  );
});
