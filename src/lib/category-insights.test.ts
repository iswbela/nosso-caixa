import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryChanges, frequentPlaces, keywordSuggestions, placeLabel, type CategoryRow } from "./category-insights.ts";

const rows: CategoryRow[] = [
  { id: "1", description: "Uber *Trip", category: "TRANSPORTE", amount: 1840 },
  { id: "2", description: "UBER *TRIP HELP", category: "TRANSPORTE", amount: 2210 },
  { id: "3", description: "Uber Uber *Trip", category: "TRANSPORTE", amount: 990 },
  { id: "4", description: "Drogaria Araujo 123", category: "FARMACIA", amount: 6490 },
  { id: "5", description: "Drogaria Araujo", category: "FARMACIA", amount: 3000 },
  { id: "6", description: "Pg *Ton Maria Bolos", category: "OUTROS", amount: 2100 },
  { id: "7", description: "PG *TON ESTACIONAMENTO", category: "OUTROS", amount: 2500 },
  { id: "8", description: "Hotmart", category: "OUTROS", amount: 9700 },
  { id: "9", description: "Zara Shopping", category: "ROUPAS", amount: 32528 },
];

test("lugares frequentes agrupam pela palavra-chave e ordenam pelo número de compras", () => {
  const p = frequentPlaces(rows);
  assert.deepEqual(
    p.map((x) => [x.label, x.count, x.total, x.category]),
    [
      ["Uber", 3, 5040, "TRANSPORTE"],
      ["Drogaria Araujo", 2, 9490, "FARMACIA"],
      ["PG", 2, 4600, "OUTROS"],
    ],
  );
  assert.equal(p[0].average, 1680);
});

test("sugestões só olham Outros, pedem 2 compras e pulam palavra-chave que já existe", () => {
  assert.deepEqual(keywordSuggestions(rows, []), [{ keyword: "pg", count: 2, total: 4600, purchaseId: "7" }]);
  assert.deepEqual(keywordSuggestions(rows, ["pg"]), []);
});

test("mudanças do mês vêm pela diferença em valor, sem Outros", () => {
  const c = categoryChanges(
    [{ key: "OUTROS", amount: 90000 }, { key: "ROUPAS", amount: 45523 }, { key: "PETS", amount: 25686 }],
    [{ key: "OUTROS", amount: 10000 }, { key: "ROUPAS", amount: 98050 }, { key: "PETS", amount: 19840 }, { key: "LAZER", amount: 52000 }],
  );
  assert.deepEqual(
    c.map((x) => [x.key, x.diff, x.percent]),
    [
      ["ROUPAS", -52527, -54],
      ["LAZER", -52000, -100],
      ["PETS", 5846, 29],
    ],
  );
});

test("rótulo do lugar", () => {
  assert.equal(placeLabel("drogaria araujo"), "Drogaria Araujo");
  assert.equal(placeLabel("pg"), "PG");
});
