// Transações 100% fictícias, no formato da API da Pluggy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { externalIdOf, isSubscriptionCharge, isoDay, matchProvisional, toPurchase, type PluggyTransaction } from "./open-finance.ts";
import { toMonth } from "./month.ts";

const card = { closingDay: 3, dueDay: 10 }; // fecha dia 3, vence dia 10

const tx = (over: Partial<PluggyTransaction>): PluggyTransaction => ({
  id: "t1",
  description: "PADARIA EXEMPLO",
  amount: 12.5,
  date: "2026-11-08T15:00:00.000Z",
  type: "DEBIT",
  status: "PENDING",
  ...over,
});

test("compra à vista vira compra com valor em centavos e fatura pelo fechamento", () => {
  const p = toPurchase(card, tx({}));
  assert.ok(!("skip" in p));
  assert.equal(p.amount, 1250);
  assert.equal(p.installments, 1);
  assert.equal(p.date, "2026-11-08");
  assert.equal(p.firstMonth, toMonth(2026, 12)); // depois do fechamento do dia 3: fatura de dezembro
  assert.equal(p.description, "Padaria Exemplo");
});

test("parcelada: a 1ª parcela vira a compra com o total; as seguintes são ignoradas", () => {
  const first = toPurchase(card, tx({ amount: 100, creditCardMetadata: { installmentNumber: 1, totalInstallments: 3 } }));
  assert.ok(!("skip" in first));
  assert.equal(first.amount, 30000);
  assert.equal(first.installments, 3);
  const named = toPurchase(card, tx({ description: "LOJA EXEMPLO 1/3", creditCardMetadata: { installmentNumber: 1, totalInstallments: 3 } }));
  assert.ok(!("skip" in named));
  assert.equal(named.description, "Loja Exemplo");
  const second = toPurchase(card, tx({ amount: 100, creditCardMetadata: { installmentNumber: 2, totalInstallments: 3 } }));
  assert.ok("skip" in second);
});

test("pagamento de fatura e estorno não entram", () => {
  assert.ok("skip" in toPurchase(card, tx({ amount: -500 })));
  assert.ok("skip" in toPurchase(card, tx({ amount: 20, type: "CREDIT" })));
});

test("usa a data da compra e o nome do estabelecimento quando existem", () => {
  const p = toPurchase(
    card,
    tx({ date: "2026-11-20T12:00:00Z", creditCardMetadata: { purchaseDate: "2026-11-02T12:00:00Z" }, merchant: { name: "Mercado Modelo" } }),
  );
  assert.ok(!("skip" in p));
  assert.equal(p.date, "2026-11-02");
  assert.equal(p.firstMonth, toMonth(2026, 11)); // antes do fechamento
  assert.equal(p.description, "Mercado Modelo");
});

test("id externo prefere o id da instituição, que não muda quando a Pluggy corrige a transação", () => {
  assert.equal(externalIdOf({ id: "abc", providerId: "999" }), "p:999");
  assert.equal(externalIdOf({ id: "abc", providerId: null }), "t:abc");
});

test("data em ISO vira o dia de São Paulo", () => {
  assert.equal(isoDay("2026-11-09T02:00:00.000Z"), "2026-11-08"); // 23h do dia 8 em SP
  assert.equal(isoDay("2026-11-09"), "2026-11-09");
});

test("conciliação: cada linha da fatura troca no máximo uma provisória, a mais próxima na data", () => {
  const dec = toMonth(2026, 12);
  const prov = [
    { id: "a", amount: 1250, installments: 1, firstMonth: dec, date: "2026-11-08" },
    { id: "b", amount: 1250, installments: 1, firstMonth: dec, date: "2026-11-12" },
    { id: "c", amount: 30000, installments: 3, firstMonth: dec, date: "2026-11-05" },
    { id: "d", amount: 999, installments: 1, firstMonth: dec, date: "2026-11-06" },
  ];
  const rows = [
    { amount: 1250, installments: 1, firstMonth: dec, date: "2026-11-11" }, // b (1 dia) ganha de a (3 dias)
    { amount: 1250, installments: 1, firstMonth: dec, date: "2026-11-09" }, // sobra a
    { amount: 1250, installments: 1, firstMonth: dec, date: "2026-11-09" }, // nenhuma sobrou
    { amount: 30000, installments: 3, firstMonth: dec, date: "2026-11-30" }, // parcelada: mesma fatura basta
    { amount: 999, installments: 1, firstMonth: dec, date: "2026-11-20" }, // longe demais
  ];
  assert.deepEqual(matchProvisional(rows, prov), ["b", "a", null, "c", null]);
});

test("cobrança de assinatura já cadastrada no cartão não vira compra nova", () => {
  const dez = toMonth(2026, 12);
  const subs = [{ amount: 3490, firstMonth: toMonth(2026, 1), endMonth: null }];
  assert.equal(isSubscriptionCharge({ amount: 3490, installments: 1, firstMonth: dez }, subs), true);
  // outro valor, parcelada, ou assinatura que ainda não começou / já acabou: entra normalmente
  assert.equal(isSubscriptionCharge({ amount: 3790, installments: 1, firstMonth: dez }, subs), false);
  assert.equal(isSubscriptionCharge({ amount: 3490, installments: 2, firstMonth: dez }, subs), false);
  assert.equal(isSubscriptionCharge({ amount: 3490, installments: 1, firstMonth: dez }, [{ amount: 3490, firstMonth: toMonth(2027, 1), endMonth: null }]), false);
  assert.equal(isSubscriptionCharge({ amount: 3490, installments: 1, firstMonth: dez }, [{ amount: 3490, firstMonth: toMonth(2026, 1), endMonth: toMonth(2026, 11) }]), false);
});
