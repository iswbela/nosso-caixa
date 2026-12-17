import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryOf, ruleCategory, ruleMatch, subcategoryOf, suggestKeyword } from "./categories.ts";

test("compras da fatura caem nas categorias pelas palavras-chave", () => {
  const cases: [string, string][] = [
    ["Araujo Loja", "FARMACIA"],
    ["Drogaria Araujo S A", "FARMACIA"],
    ["Paypal*Pp*", "JOGOS"],
    ["IOF de Compra Internacional", "JOGOS"],
    ['IOF de "Roblox.Com"', "JOGOS"],
    ["Roblox.Com", "JOGOS"],
    ["Enjoei *Taisla Regina", "ROUPAS"],
    ["Uniao Pet Participacoes S.a.", "PETS"],
    ["Pix no Crédito - Uniao Pet Participacoes S.a.", "PETS"],
    ["Petz", "PETS"],
    ["Uber Uber *Trip Help.U", "TRANSPORTE"],
    ["99 Food", "COMIDA"],
    ["Zé Delivery-D7", "COMIDA"],
    ["Villagium - Pix no Crédito - Gizelle de Araujo Hamburgueria Artesanal", "COMIDA"],
    ["Netflix.Com", "ASSINATURAS"],
    ["Apple.Com/Bill", "ASSINATURAS"],
    ["Amazon Ad Free For Pri", "ASSINATURAS"],
    ["Aliexpress", "COMPRAS"],
    ["Cea Bhb 617 Ecpc", "ROUPAS"],
    ["Renner", "ROUPAS"],
    ["Shein *Shein.Com", "ROUPAS"],
    ["Bel Cosmeticos", "BELEZA"],
    ["Antonio Auto Pecas", "CARRO"],
    ["Posto Petrobras", "CARRO"],
    ["Boleto no Crédito - Itau Unibanco Holding S.a.", "CONTAS"],
    ["Airbnb * Hm8jr3mk9x", "LAZER"],
    ["Ticketmaster*Ticketmas", "LAZER"],
    ["Alascapitangui", "OUTROS"],
  ];
  for (const [d, c] of cases) assert.equal(ruleCategory(d), c, d);
});

test("palavra-chave casa só no começo de uma palavra", () => {
  assert.equal(ruleCategory("Supermercado Extra"), "MERCADO");
  assert.equal(ruleCategory("Extrato"), "OUTROS");
  assert.equal(ruleCategory("Compet Ltda"), "OUTROS"); // "pet" no meio da palavra não conta
});

test("regras do grupo vencem as do app, e a escolha da compra vence tudo", () => {
  const rules = [{ keyword: "araujo loja", category: "MERCADO" }];
  assert.equal(ruleCategory("Araujo Loja", rules), "MERCADO");
  assert.equal(ruleCategory("Drogaria Araujo S A", rules), "FARMACIA");
  assert.equal(categoryOf({ description: "Araujo Loja", category: "EMERGENCIA" }, rules), "EMERGENCIA");
  assert.equal(categoryOf({ description: "Araujo Loja", category: null }, rules), "MERCADO");
});

test("assinatura sem palavra-chave vai para Assinaturas", () => {
  assert.equal(categoryOf({ description: "Clube Xpto", recurring: true }), "ASSINATURAS");
  assert.equal(categoryOf({ description: "Clube Xpto" }), "OUTROS");
});

test("sugestão de palavra-chave tira prefixo, código e números", () => {
  assert.equal(suggestKeyword("Enjoei *Taisla Regina"), "enjoei");
  assert.equal(suggestKeyword("Pix no Crédito - Uniao Pet Participacoes S.a."), "uniao pet participacoes");
  assert.equal(suggestKeyword("Uber Uber *Trip Help.U"), "uber");
  assert.equal(suggestKeyword("Cea Bhb 617 Ecpc"), "cea bhb");
  assert.equal(suggestKeyword("Pay2all Instituicao de Pagamento Ltda."), "pay2all instituicao");
  assert.equal(suggestKeyword("IOF de Compra Internacional"), "iof");
});

test("subcategoria vem da escolha na compra ou da palavra-chave do grupo", () => {
  const rules = [{ keyword: "estapar", category: "CARRO", subcategoryId: "est" }];
  assert.deepEqual(ruleMatch("Estapar Shopping", rules), { category: "CARRO", subcategoryId: "est" });
  // palavra-chave que já vem com o app não tem subcategoria
  assert.deepEqual(ruleMatch("Estacionamento Centro", rules), { category: "CARRO", subcategoryId: null });
  assert.equal(subcategoryOf({ description: "Estapar Shopping" }, rules), "est");
  assert.equal(subcategoryOf({ description: "Multiplan", category: "CARRO", subcategoryId: "shop" }, rules), "shop");
  // categoria escolhida na compra vence a palavra-chave inteira, subcategoria incluída
  assert.equal(subcategoryOf({ description: "Estapar Shopping", category: "LAZER" }, rules), null);
});
