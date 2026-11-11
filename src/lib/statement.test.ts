// Dados 100% fictícios, só no formato da exportação da fatura da Nubank.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStatement, parseAmount, cleanTitle, decodeStatement } from "./statement.ts";
import { invoiceMonthFor, openInvoiceMonth } from "./finance.ts";
import { toMonth } from "./month.ts";

const CSV = `date,title,amount
2026-03-12,Padaria Exemplo,"12,50"
2026-03-11,Loja Ficticia - Parcela 1/3,"40,00"
2026-03-10,Restaurante Teste - NuPay,"- 30,00"
2026-03-09,Restaurante Teste - NuPay,"30,00"
2026-03-08,Pagamento recebido,"- 1.500,00"
2026-03-07,Ifd*Lanchonete Modelo,"25,90"
2026-02-27,Assinatura Demo - Parcela 4/12,"19,99"
2026-02-27,Pix no Crédito - FULANO DE TAL - 2/2,"1.234,56"
`;

const OFX = `OFXHEADER:100
DATA:OFXSGML
<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260312000000[-3:BRT]
<TRNAMT>-12.50
<FITID>a1
<MEMO>Padaria Exemplo
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT</TRNTYPE>
<DTPOSTED>20260308000000[-3:BRT]</DTPOSTED>
<TRNAMT>1500.00</TRNAMT>
<FITID>a2</FITID>
<MEMO>Pagamento recebido</MEMO>
</STMTTRN>
<STMTTRN>
<TRNTYPE>DEBIT</TRNTYPE>
<DTPOSTED>20260227000000[-3:BRT]</DTPOSTED>
<TRNAMT>-19.99</TRNAMT>
<FITID>a3</FITID>
<MEMO>Loja Exemplo, Centro - Parcela 4/12</MEMO>
</STMTTRN>
</BANKTRANLIST></CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`;

test("valores no formato brasileiro e internacional", () => {
  assert.equal(parseAmount("19,43"), 1943);
  assert.equal(parseAmount("- 5.119,51"), -511951);
  assert.equal(parseAmount("-19.43"), -1943);
  assert.equal(parseAmount("5119.51"), 511951);
  assert.equal(parseAmount("1,234.56"), 123456);
  assert.equal(parseAmount("R$ 7"), 700);
});

test("CSV: lê gastos, separa pagamento e estorno", () => {
  const s = parseStatement(CSV);
  assert.equal(s.format, "csv");
  assert.deepEqual(
    s.rows.map((r) => [r.date, r.description, r.amount, r.installment, r.installments]),
    [
      ["2026-03-12", "Padaria Exemplo", 1250, 1, 1],
      ["2026-03-11", "Loja Ficticia", 4000, 1, 3],
      ["2026-03-07", "iFood · Lanchonete Modelo", 2590, 1, 1],
      ["2026-02-27", "Assinatura Demo", 1999, 4, 12],
      ["2026-02-27", "Pix no Crédito - Fulano de Tal", 123456, 2, 2],
    ],
  );
  assert.deepEqual(
    s.ignored.map((i) => i.reason).sort(),
    ["Estornado", "Estorno", "Pagamento da fatura"],
  );
});

test("CSV com ponto e vírgula e data dd/mm/aaaa", () => {
  const s = parseStatement("Data;Descrição;Valor\n12/03/2026;Padaria;12,50\n");
  assert.deepEqual(s.rows.map((r) => [r.date, r.amount]), [["2026-03-12", 1250]]);
});

test("OFX com e sem tags de fechamento", () => {
  const s = parseStatement(OFX);
  assert.equal(s.format, "ofx");
  assert.deepEqual(
    s.rows.map((r) => [r.date, r.description, r.amount, r.installment, r.installments]),
    [
      ["2026-03-12", "Padaria Exemplo", 1250, 1, 1],
      ["2026-02-27", "Loja Exemplo Centro", 1999, 4, 12],
    ],
  );
  assert.equal(s.ignored[0].reason, "Pagamento da fatura");
});

test("OFX em Windows-1252 é decodificado", () => {
  const bytes = new Uint8Array([0x43, 0x72, 0xe9, 0x64, 0x69, 0x74, 0x6f]); // "Crédito" em 1252
  assert.equal(decodeStatement(bytes.buffer), "Crédito");
});

test("limpeza de títulos", () => {
  assert.deepEqual(cleanTitle("Mp *Lojinha - Parcela 1/2"), { description: "Lojinha", installment: 1, installments: 2 });
  assert.deepEqual(cleanTitle("iFood - NuPay - 3/3"), { description: "iFood - NuPay", installment: 3, installments: 3 });
  assert.equal(cleanTitle("Boleto no Crédito - EMPRESA TESTE S A").description, "Boleto no Crédito - Empresa Teste S A");
});

test("arquivo sem colunas conhecidas dá erro claro", () => {
  assert.throws(() => parseStatement("foo,bar\n1,2\n"), /colunas/);
});

test("mês da fatura pela data da compra", () => {
  const nubank = { closingDay: 27, dueDay: 4 }; // fecha 27, vence 4 do mês seguinte
  assert.equal(invoiceMonthFor(nubank, "2026-10-26"), toMonth(2026, 11));
  assert.equal(invoiceMonthFor(nubank, "2026-10-27"), toMonth(2026, 12));
  assert.equal(invoiceMonthFor(nubank, "2026-11-10"), toMonth(2026, 12));
  const outro = { closingDay: 3, dueDay: 10 }; // fecha 3, vence 10 do mesmo mês
  assert.equal(invoiceMonthFor(outro, "2026-11-02"), toMonth(2026, 11));
  assert.equal(invoiceMonthFor(outro, "2026-11-03"), toMonth(2026, 12));
  assert.equal(invoiceMonthFor({ closingDay: 31, dueDay: 8 }, "2026-02-28"), toMonth(2026, 4));
});

test("openInvoiceMonth: abre na fatura ainda aberta", () => {
  const nubank = { closingDay: 27, dueDay: 4 };
  const outro = { closingDay: 3, dueDay: 10 };
  assert.equal(openInvoiceMonth([nubank], "2026-11-11"), toMonth(2026, 12)); // fecha 27/11, vence 4/12
  assert.equal(openInvoiceMonth([nubank], "2026-11-28"), toMonth(2027, 1));
  assert.equal(openInvoiceMonth([outro], "2026-11-11"), toMonth(2026, 12)); // fechou 3/11: próxima fecha 3/12
  assert.equal(openInvoiceMonth([nubank, { closingDay: 15, dueDay: 25 }], "2026-11-11"), toMonth(2026, 11));
  assert.equal(openInvoiceMonth([], "2026-11-11"), toMonth(2026, 11));
});
