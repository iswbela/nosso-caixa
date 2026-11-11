import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickEntry, formatDescription } from "./quick-entry.ts";

const TODAY = new Date(2026, 10, 10, 15, 30); // terça, 10/11/2026

function ok(text: string) {
  const r = parseQuickEntry(text, TODAY);
  if (!r.ok) assert.fail(`"${text}" deveria ser aceito: ${r.error}`);
  return r.entry;
}
function err(text: string) {
  const r = parseQuickEntry(text, TODAY);
  assert.equal(r.ok, false, `"${text}" deveria pedir ajuda`);
  return (r as { error: string }).error;
}

test("ordem das palavras não importa", () => {
  for (const t of ["mcdonalds 47 hoje", "hoje mcdonalds 47", "mcdonalds hoje 47", "47 mcdonalds hoje"]) {
    const e = ok(t);
    assert.equal(e.description, "Mcdonalds");
    assert.equal(e.amount, 4700);
    assert.equal(e.date, "2026-11-10");
  }
  const e = ok("ontem mcdonalds 47");
  assert.equal(e.date, "2026-11-09");
  assert.equal(ok("mcdonalds ontem 47").date, "2026-11-09");
});

test("sem data assume hoje", () => {
  const e = ok("padaria 12,50");
  assert.equal(e.date, "2026-11-10");
  assert.equal(e.dateGiven, false);
  assert.equal(e.amount, 1250);
});

test("datas reconhecidas", () => {
  assert.equal(ok("cinema 30 anteontem").date, "2026-11-08");
  assert.equal(ok("cinema 30 antes de ontem").date, "2026-11-08");
  assert.equal(ok("cinema 30 10/11").date, "2026-11-10");
  assert.equal(ok("cinema 30 3/11").date, "2026-11-03");
  assert.equal(ok("cinema 30 03/11/2025").date, "2025-11-03");
  assert.equal(ok("cinema 30 03-11-26").date, "2026-11-03");
  assert.equal(ok("cinema 30 2026-10-31").date, "2026-10-31");
  assert.equal(ok("cinema 30 dia 5").date, "2026-11-05");
  assert.equal(ok("cinema 30 dia 20").date, "2026-10-20"); // dia 20 ainda não chegou: mês passado
  assert.equal(ok("cinema 30 terça").date, "2026-11-10");
  assert.equal(ok("cinema 30 terça feira").date, "2026-11-10");
  assert.equal(ok("cinema 30 segunda-feira").date, "2026-11-09");
  assert.equal(ok("sexta passada cinema 30").date, "2026-11-06");
  assert.equal(ok("cinema 30 sábado").date, "2026-11-07");
  assert.equal(ok("cinema 30 domingo").date, "2026-11-08");
  assert.equal(ok("cinema 30 quarta").date, "2026-11-04");
});

test("data sem ano muito no futuro é do ano passado", () => {
  const r = parseQuickEntry("presente 50 20/12", new Date(2027, 0, 5));
  assert.ok(r.ok);
  assert.equal(r.ok && r.entry.date, "2026-12-20");
});

test("valores em vários formatos", () => {
  assert.equal(ok("mercado 182,40").amount, 18240);
  assert.equal(ok("mercado 182.40").amount, 18240);
  assert.equal(ok("mercado R$ 1.234,56").amount, 123456);
  assert.equal(ok("mercado R$47").amount, 4700);
  assert.equal(ok("mercado 47 reais").amount, 4700);
  assert.equal(ok("mercado 47,5").amount, 4750);
});

test("números da descrição não viram valor quando o valor está marcado", () => {
  const e = ok("posto 7 R$ 200 ontem");
  assert.equal(e.amount, 20000);
  assert.equal(e.description, "Posto 7");
  const e2 = ok("pizza 2 sabores 59,90");
  assert.equal(e2.amount, 5990);
  assert.equal(e2.description, "Pizza 2 Sabores");
});

test("parcelas e compartilhado", () => {
  const e = ok("tênis 600 em 3x terça");
  assert.equal(e.installments, 3);
  assert.equal(e.amount, 60000);
  assert.equal(e.description, "Tênis");
  assert.equal(ok("geladeira 3000 10 vezes").installments, 10);
  assert.equal(ok("geladeira 3000 12 parcelas").installments, 12);
  assert.equal(ok("mercado 300 dividido").shared, true);
});

test("tira palavras de ligação e formata a descrição", () => {
  assert.equal(ok("gastei 30 no pão de queijo hoje").description, "Pão de Queijo");
  assert.equal(ok("paguei 120 na farmácia ontem").description, "Farmácia");
  assert.equal(ok("iFood 45").description, "iFood");
  assert.equal(formatDescription("POSTO SHELL"), "Posto Shell");
});

test("pede uma formatação melhor quando não entende", () => {
  assert.match(err("mcdonalds hoje"), /valor/);
  assert.match(err("47 hoje"), /com o que/);
  assert.match(err("posto 7 200"), /mais de um valor/);
  assert.match(err("lanche 20 31/02"), /data/);
  assert.match(err("lanche 20 hoje ontem"), /mais de uma data/);
  assert.match(err("lanche 0"), /maior que zero/);
  assert.match(err(""), /Escreva/);
});

const PEOPLE = [
  { id: "c1", name: "Maria Clara" },
  { id: "c2", name: "João" },
  { id: "c3", name: "Maria Eduarda" },
];
function withPeople(text: string, contacts = PEOPLE) {
  return parseQuickEntry(text, { today: TODAY, contacts });
}

test("pessoa cadastrada na frase divide o gasto com ela", () => {
  for (const t of ["mcdonalds 47 hj maria clara", "maria clara mcdonalds 47 hoje", "mcdonalds com Maria Clara 47 hj", "hj 47 mcdonalds da maria clara"]) {
    const r = withPeople(t);
    if (!r.ok) assert.fail(t + ": " + r.error);
    assert.equal(r.entry.description, "Mcdonalds", t);
    assert.equal(r.entry.contactId, "c1");
    assert.equal(r.entry.percent, null);
    assert.equal(r.entry.amount, 4700);
    assert.equal(r.entry.date, "2026-11-10");
  }
  const j = withPeople("uber 20 ontem joao");
  assert.ok(j.ok && j.entry.contactId === "c2" && j.entry.description === "Uber");
});

test("primeiro nome só vale quando não é ambíguo", () => {
  const r = withPeople("mercado 80 maria");
  assert.ok(r.ok && r.entry.contactId === null && r.entry.description === "Mercado Maria");
  const only = withPeople("mercado 80 maria", [PEOPLE[0], PEOPLE[1]]);
  assert.ok(only.ok && only.entry.contactId === "c1" && only.entry.description === "Mercado");
});

test("parte da pessoa: 100%, 50%, metade", () => {
  const a = withPeople("farmácia 60 hj maria clara 100%");
  assert.ok(a.ok && a.entry.percent === 100 && a.entry.contactId === "c1" && a.entry.description === "Farmácia");
  const b = withPeople("pizza 90 joão meio a meio");
  assert.ok(b.ok && b.entry.percent === 50 && b.entry.contactId === "c2" && b.entry.description === "Pizza");
  const c = withPeople("pizza 90 metade joão");
  assert.ok(c.ok && c.entry.percent === 50);
  const d = withPeople("pizza 90 joão 30%");
  assert.ok(!d.ok && /50%/.test(d.error));
  const e = withPeople("pizza 90 100%");
  assert.ok(!e.ok && /pessoa cadastrada/.test(e.error));
});

test("só o nome da pessoa não é um gasto", () => {
  const r = withPeople("maria clara 47 hoje");
  assert.ok(!r.ok && /com o que/.test(r.error));
});

test("pessoa na frase tem prioridade sobre o dividido do grupo", () => {
  const r = withPeople("mercado 300 dividido joão");
  assert.ok(r.ok && r.entry.contactId === "c2" && r.entry.shared === false);
});
