import { test } from "node:test";
import assert from "node:assert/strict";
import { foldText, matchesQuery } from "./search.ts";

test("foldText tira acentos e maiúsculas", () => {
  assert.equal(foldText("Açaí CAFÉ"), "acai cafe");
});

test("matchesQuery: busca vazia aceita tudo", () => {
  assert.equal(matchesQuery("Uber", ""), true);
  assert.equal(matchesQuery("Uber", "   "), true);
});

test("matchesQuery ignora acentos e caixa", () => {
  assert.equal(matchesQuery("Açaí da praça", "acai"), true);
  assert.equal(matchesQuery("Hjj Cosmeticos", "COSMÉTICOS"), true);
});

test("matchesQuery exige todas as palavras, em qualquer ordem", () => {
  assert.equal(matchesQuery("Pix no Crédito - Dlocal Brasil", "dlocal pix"), true);
  assert.equal(matchesQuery("Pix no Crédito - Dlocal Brasil", "dlocal uber"), false);
});
