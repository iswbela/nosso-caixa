import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtCur, parseAwesome, parseFrankfurter, rateOf, toBRL, type FxRates } from "./fx.ts";
import { toMonth } from "./month.ts";
import {
  detailCurrencies,
  detailsCost,
  extraPerMonth,
  firstMonthCovering,
  itemAmount,
  itemsCost,
  monthNet,
  optionCost,
  planCost,
  projectPlan,
  type BasisMonth,
  type PlanDetails,
} from "./plan.ts";

const rates: FxRates = { EUR: 6, GBP: 7.5, USD: 5 };
const JAN = toMonth(2027, 1);
const flat = (month: number, over: Partial<BasisMonth> = {}): BasisMonth => ({ month, income: 1000000, bills: 300000, cards: 100000, others: 0, fresh: 0, closed: false, ...over });

const exchange: PlanDetails = {
  days: 0,
  marginBps: 0,
  chosenId: "lon4",
  options: [
    { id: "lon4", destination: "Londres", agency: "Agência A", weeks: 4, currency: "GBP", price: 200000 },
    { id: "lon12", destination: "Londres", agency: "Agência B", weeks: 12, currency: "GBP", price: 500000 },
    { id: "dub8", destination: "Dublin", agency: "Agência A", weeks: 8, currency: "EUR", price: 300000 },
  ],
  items: [
    { id: "voo", label: "Passagem aérea", amount: 600000, currency: "BRL", per: "TOTAL" },
    { id: "vida", label: "Custo de vida", amount: 20000, currency: "GBP", per: "WEEK" },
  ],
};

test("toBRL converte pela cotação e aplica a margem", () => {
  assert.equal(toBRL(100000, "EUR", rates), 600000);
  assert.equal(toBRL(100000, "BRL", {}), 100000);
  assert.equal(toBRL(100000, "EUR", rates, 350), 621000); // 3,5% de IOF e spread
  assert.equal(toBRL(100000, "CAD", rates), null); // sem cotação
  assert.equal(rateOf({ EUR: 0 }, "EUR"), null);
  assert.equal(fmtCur(123456, "EUR"), "€ 1.234,56");
});

test("as duas fontes de cotação viram reais por unidade da moeda", () => {
  const a = parseAwesome({ EURBRL: { bid: "6.1917", ask: "6.1937" }, GBPBRL: { bid: "7.40" }, USDBRL: { ask: "x" } });
  assert.equal(a.EUR, 6.1937); // vale o preço de venda
  assert.equal(a.GBP, 7.4);
  assert.equal(a.USD, undefined);
  const f = parseFrankfurter({ base: "BRL", rates: { EUR: 0.16, GBP: 0.125 } });
  assert.equal(f.EUR, 6.25);
  assert.equal(f.GBP, 8);
  assert.deepEqual(parseAwesome(null), {});
  assert.deepEqual(parseFrankfurter({}), {});
});

test("itens por dia e por semana seguem a duração", () => {
  assert.equal(itemAmount({ amount: 1000, per: "DAY" }, 10), 10000);
  assert.equal(itemAmount({ amount: 1000, per: "WEEK" }, 10), 2000); // 10 dias = 2 semanas cheias
  assert.equal(itemAmount({ amount: 1000, per: "TOTAL" }, 10), 1000);
  const trip: PlanDetails = {
    days: 5,
    marginBps: 0,
    chosenId: null,
    options: [],
    items: [
      { id: "h", label: "Hotel", amount: 10000, currency: "EUR", per: "DAY" },
      { id: "p", label: "Passeios", amount: 50000, currency: "BRL", per: "TOTAL" },
    ],
  };
  // 5 × € 100 × 6 + R$ 500
  assert.equal(itemsCost(trip.items, trip.days, rates), 350000);
  assert.equal(detailsCost(trip, rates), 350000);
  assert.equal(detailsCost(trip, {}), null); // falta a cotação do euro
  assert.deepEqual(detailCurrencies(trip), ["EUR"]);
});

test("cada opção de intercâmbio soma o pacote e os outros custos pela duração dela", () => {
  // Londres 4 semanas: £ 2.000 × 7,5 + R$ 6.000 + 4 × £ 200 × 7,5
  assert.deepEqual(optionCost(exchange, exchange.options[0], rates), { total: 2700000, pack: 1500000, extras: 1200000 });
  // Londres 12 semanas: £ 5.000 × 7,5 + R$ 6.000 + 12 × £ 200 × 7,5
  assert.equal(optionCost(exchange, exchange.options[1], rates)?.total, 6150000);
  // o custo do plano é o da opção escolhida
  assert.equal(detailsCost(exchange, rates), 2700000);
  assert.equal(detailsCost({ ...exchange, chosenId: "dub8" }, rates), 300000 * 6 + 600000 + 8 * 20000 * 7.5);
  assert.equal(detailsCost({ ...exchange, chosenId: null }, rates), null);
  assert.deepEqual(detailCurrencies(exchange), ["GBP", "EUR"]);
});

test("planCost usa a cotação de hoje e cai no valor guardado quando ela falta", () => {
  assert.equal(planCost({ cost: 2500000, details: exchange }, rates), 2700000);
  assert.equal(planCost({ cost: 2500000, details: exchange }, {}), 2500000);
  assert.equal(planCost({ cost: 800000, details: null }, rates), 800000);
  assert.equal(planCost({ cost: null, details: { ...exchange, options: [], items: [] } }, rates), null);
});

test("a projeção além do mês-alvo mostra quando o plano passa a caber", () => {
  const basis = Array.from({ length: 12 }, (_, k) => flat(JAN + k));
  const answers = { startMonth: JAN, targetMonth: JAN + 11, cost: null, saved: 0, monthlySpend: 0, extras: [{ id: "e", label: "Bônus", amount: 900000, month: JAN + 2, certain: false }], oneOffs: [] };
  const p = projectPlan(basis, answers);
  // sobram 6.000 por mês
  assert.equal(monthNet(p.months[0]), 600000);
  assert.equal(firstMonthCovering(p.months, 2700000, false), JAN + 4); // 5 meses × 6.000
  assert.equal(firstMonthCovering(p.months, 2700000, true), JAN + 2); // 18.000 + 9.000 prováveis
  assert.equal(firstMonthCovering(p.months, 2700000, false, JAN + 6), JAN + 6);
  assert.equal(firstMonthCovering(p.months, 99000000, true), null);
  // "em 6 meses dá para Londres por 4 semanas, mas não por 12"
  const have = p.months[5].balance;
  assert.ok(have >= optionCost(exchange, exchange.options[0], rates)!.total);
  assert.ok(have < optionCost(exchange, exchange.options[1], rates)!.total);
});

test("extraPerMonth divide o que falta pelos meses até o alvo", () => {
  assert.equal(extraPerMonth(300000, JAN, JAN + 2), 100000);
  assert.equal(extraPerMonth(100000, JAN, JAN), 100000);
  assert.equal(extraPerMonth(0, JAN, JAN + 5), 0);
  assert.equal(extraPerMonth(-5, JAN, JAN + 5), 0);
});
