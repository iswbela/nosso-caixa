// Usuário de homologação: um casal com dados em todas as telas (gastos compartilhados e individuais).
// Os meses são relativos ao mês atual, então os dados continuam "vivos" quando o script roda de novo.
//
// Uso:
//   npm run db:seed:homolog            — cria se ainda não existir
//   npm run db:seed:homolog -- --reset — apaga o grupo/usuários de homologação e recria
//
// Login: homolog@nossocaixa.app / homolog123  (parceiro: homolog2@nossocaixa.app, mesma senha)
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const now = new Date();
const CUR = now.getFullYear() * 12 + now.getMonth(); // índice do mês atual
const r = (v) => Math.round(v * 100);
const label = (m) =>
  ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"][m % 12] +
  " " + Math.floor(m / 12);
/** Data dentro do mês `m` (dia limitado a 28). */
const dateIn = (m, day) => new Date(Math.floor(m / 12), m % 12, Math.min(day, 28), 12);

const EMAIL_A = "homolog@nossocaixa.app";
const EMAIL_B = "homolog2@nossocaixa.app";
const PASSWORD = "homolog123";
const GROUP = "Casa Homologação";

async function reset() {
  const users = await prisma.user.findMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
  const groupIds = (await prisma.membership.findMany({ where: { userId: { in: users.map((u) => u.id) } } })).map((m) => m.groupId);
  await prisma.group.deleteMany({ where: { id: { in: groupIds }, name: GROUP } });
  await prisma.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
}

async function main() {
  if (process.argv.includes("--reset")) await reset();
  if (await prisma.user.findUnique({ where: { email: EMAIL_A } })) {
    console.log("Usuário de homologação já existe. Use --reset para recriar.");
    return;
  }

  const hash = await bcrypt.hash(PASSWORD, 12);
  const ana = await prisma.user.create({ data: { name: "Ana Homolog", email: EMAIL_A, passwordHash: hash } });
  const bruno = await prisma.user.create({ data: { name: "Bruno Homolog", email: EMAIL_B, passwordHash: hash } });

  const g = await prisma.group.create({
    data: {
      name: GROUP,
      splitMode: "INCOME",
      housingTarget: 30,
      reserveGoal: r(40000),
      members: {
        create: [
          { userId: ana.id, role: "OWNER", color: "#7c3aed", dailyBudget: r(1200), dashboardCards: ["divisao", "categorias"] },
          { userId: bruno.id, role: "MEMBER", color: "#0d9488", dailyBudget: r(900), dashboardCards: ["moradia", "proximos"] },
        ],
      },
    },
  });
  const gid = g.id;
  await prisma.user.updateMany({ where: { id: { in: [ana.id, bruno.id] } }, data: { activeGroupId: gid } });

  // ---------- Renda ----------
  await prisma.income.createMany({
    data: [
      { groupId: gid, userId: ana.id, description: "Salário", amount: r(12500), startMonth: CUR - 12, thirteenth: true, thirteenthMode: "SPLIT" },
      { groupId: gid, userId: bruno.id, description: "Salário", amount: r(8700), startMonth: CUR - 12, thirteenth: true, thirteenthMode: "DECEMBER" },
      { groupId: gid, userId: bruno.id, description: "Freela de design", amount: r(1800), startMonth: CUR - 2, endMonth: CUR + 1 },
      { groupId: gid, userId: ana.id, description: "Aluguel da vaga de garagem", amount: r(250), startMonth: CUR - 6 },
    ],
  });

  // ---------- Contas (Casa e Contas) ----------
  const bill = (payerId, title, amount, dueDay, extra = {}) => ({
    groupId: gid, payerId, title, amount: r(amount), dueDay, startMonth: CUR - 4, ...extra,
  });
  await prisma.bill.createMany({
    data: [
      // compartilhadas (da casa)
      bill(ana.id, "Aluguel", 3400, 5, { shared: true, housing: true, category: "MORADIA", icon: "key" }),
      bill(bruno.id, "Condomínio", 820, 10, { shared: true, housing: true, category: "MORADIA", icon: "building" }),
      bill(bruno.id, "Luz", 285, 12, { shared: true, housing: true, estimated: true, category: "CASA", icon: "bolt", note: "varia com o ar-condicionado" }),
      bill(ana.id, "Internet", 119.9, 15, { shared: true, housing: true, category: "CASA", icon: "wifi" }),
      bill(bruno.id, "Gás", 92, 20, { shared: true, housing: true, estimated: true, category: "CASA", icon: "flame" }),
      bill(ana.id, "Diarista", 600, 28, { shared: true, category: "CASA", icon: "home" }),
      bill(ana.id, "Reserva do casal", 1500, 6, { shared: true, category: "RESERVA", icon: "piggy" }),
      // individuais — Ana
      bill(ana.id, "Academia", 139.9, 10, { category: "SAUDE", icon: "heart" }),
      bill(ana.id, "Curso de inglês", 480, 7, { category: "EDUCACAO", icon: "book", endMonth: CUR + 5 }),
      bill(ana.id, "Ajuda pra mãe", 700, 5, { category: "FAMILIA", icon: "heart" }),
      // individuais — Bruno
      bill(bruno.id, "Plano de saúde", 540, 15, { category: "SAUDE", icon: "heart" }),
      bill(bruno.id, "Seguro do carro", 289.5, 18, { category: "TRANSPORTE", icon: "car" }),
      bill(bruno.id, "Celular", 59.9, 22, { category: "PESSOAL", icon: "receipt" }),
      bill(bruno.id, "IPVA (cota única)", 1980, 25, { category: "TRANSPORTE", icon: "car", startMonth: CUR + 2, endMonth: CUR + 2 }),
    ],
  });
  const bills = await prisma.bill.findMany({ where: { groupId: gid } });

  // ---------- Cartões ----------
  const nubank = await prisma.card.create({
    data: { groupId: gid, ownerId: ana.id, bank: "Nubank", name: "Roxinho", color: "#820ad1", design: "nubank:roxo", network: "mastercard", last4: "4821", closingDay: 3, dueDay: 10, limit: r(18000) },
  });
  const inter = await prisma.card.create({
    data: { groupId: gid, ownerId: bruno.id, bank: "Inter", name: "Inter Black", color: "#1c1c1c", design: "inter:black", network: "mastercard", last4: "0937", closingDay: 25, dueDay: 2, limit: r(12000) },
  });
  const casa = await prisma.card.create({
    data: { groupId: gid, ownerId: ana.id, bank: "Itaú", name: "Cartão da casa", color: "#ec7000", design: "itau:laranja", network: "visa", last4: "7710", closingDay: 28, dueDay: 7, limit: r(10000), housing: true },
  });

  // ---------- Pessoas de fora do grupo ----------
  const mari = await prisma.contact.create({ data: { groupId: gid, createdById: ana.id, name: "Mariana (irmã)", defaultPercent: 50 } });
  const caio = await prisma.contact.create({ data: { groupId: gid, createdById: bruno.id, name: "Caio", defaultPercent: 100 } });

  // ---------- Compras ----------
  const buy = (card, createdById, description, amount, firstMonth, day, extra = {}) => ({
    groupId: gid, cardId: card.id, createdById, description, amount: r(amount), firstMonth,
    purchasedAt: dateIn(firstMonth - 1, day), ...extra,
  });
  const purchases = [];
  for (const m of [CUR - 3, CUR - 2, CUR - 1, CUR, CUR + 1]) {
    // compartilhadas do mês no cartão da casa
    purchases.push(
      buy(casa, ana.id, "Mercado do mês", 1380 + (m % 3) * 95, m, 6, { shared: true }),
      buy(casa, bruno.id, "Feira e hortifrúti", 310 + (m % 2) * 40, m, 13, { shared: true }),
      buy(casa, ana.id, "Farmácia", 145 + (m % 4) * 22, m, 18, { shared: true }),
    );
    if (m <= CUR) {
      purchases.push(
        buy(nubank, ana.id, "Restaurante a dois", 238 + (m % 3) * 41, m, 21, { shared: true }),
        buy(inter, bruno.id, "Uber e 99", 186 + (m % 2) * 37, m, 15),
        buy(nubank, ana.id, "Roupas e cuidados", 420 + (m % 3) * 60, m, 9),
      );
    }
  }
  purchases.push(
    // assinaturas
    buy(nubank, ana.id, "Netflix", 55.9, CUR - 8, 1, { recurring: true, shared: true }),
    buy(nubank, ana.id, "Spotify Família", 34.9, CUR - 8, 1, { recurring: true, shared: true }),
    buy(inter, bruno.id, "Adobe Creative Cloud", 124, CUR - 5, 3, { recurring: true }),
    buy(nubank, ana.id, "iCloud 200 GB", 14.9, CUR - 10, 2, { recurring: true }),
    // parceladas
    buy(casa, ana.id, "Geladeira frost free", 4290, CUR - 2, 20, { installments: 10, shared: true }),
    buy(nubank, ana.id, "Notebook novo", 6480, CUR - 1, 11, { installments: 12 }),
    buy(inter, bruno.id, "Pneus do carro", 1860, CUR - 1, 4, { installments: 4 }),
    buy(casa, bruno.id, "Sofá retrátil", 3150, CUR + 1, 2, { installments: 6, shared: true }),
    // só controle: não soma na fatura
    buy(casa, ana.id, "Detalhe: itens de limpeza (dentro do mercado)", 160, CUR, 6, { offInvoice: true, shared: true }),
    // futura
    buy(nubank, ana.id, "Hotel do fim de ano", 2400, CUR + 1, 5, { installments: 3, shared: true }),
  );
  await prisma.cardPurchase.createMany({ data: purchases });

  // divididas com pessoas (de fora ou do grupo): cada uma grava junto quem divide
  const withC = (contactId, weight = 1, amount = 0) => ({ contactId, weight, amount });
  const withU = (userId, weight = 1, amount = 0) => ({ userId, weight, amount });
  const split = (data, rows, mode = "EQUAL", ownerWeight = 1) =>
    prisma.cardPurchase.create({ data: { ...data, splitMode: mode, ownerWeight, splits: { create: rows } } });
  await split(buy(nubank, ana.id, "Presente da mãe (metade da Mari)", 680, CUR, 14), [withC(mari.id)]);
  await split(buy(nubank, ana.id, "Passagem da Mari", 890, CUR - 1, 19), [withC(mari.id)], "SHARES", 0);
  await split(buy(inter, bruno.id, "Ingressos do show (Caio)", 540, CUR, 8), [withC(caio.id)], "SHARES", 0);
  await split(buy(inter, bruno.id, "Churrasco com Caio", 360, CUR - 1, 23), [withC(caio.id)]);
  await split(buy(nubank, ana.id, "Pizza com Mari e Caio", 186.4, CUR, 16), [withC(mari.id), withC(caio.id)]);
  await split(buy(inter, bruno.id, "Presente de aniversário do pai", 300, CUR, 11), [withU(ana.id, 1, r(120)), withC(mari.id, 1, r(80))], "VALUES");

  // ---------- Fatura importada (Importar) ----------
  const imported = [
    ["Padaria Pão Quente", 48.5], ["Posto Shell", 260], ["Amazon Marketplace", 189.9], ["Drogasil", 73.4], ["iFood", 96.8],
  ];
  const imp = await prisma.statementImport.create({
    data: {
      groupId: gid, cardId: inter.id, createdById: bruno.id, fileName: `fatura-inter-${label(CUR - 1).toLowerCase().replace(" ", "-")}.csv`,
      format: "csv", invoiceMonth: CUR - 1, count: imported.length, total: imported.reduce((s, [, v]) => s + r(v), 0),
    },
  });
  await prisma.cardPurchase.createMany({
    data: imported.map(([d, v], i) => ({ ...buy(inter, bruno.id, d, v, CUR - 1, 3 + i * 4), importId: imp.id })),
  });
  // importação desfeita (aparece no histórico)
  const undone = await prisma.statementImport.create({
    data: {
      groupId: gid, cardId: nubank.id, createdById: ana.id, fileName: "fatura-nubank-duplicada.ofx", format: "ofx",
      invoiceMonth: CUR - 2, count: 1, total: r(99), undoneAt: dateIn(CUR - 2, 15),
    },
  });
  await prisma.cardPurchase.create({ data: { ...buy(nubank, ana.id, "Compra duplicada", 99, CUR - 2, 10), importId: undone.id } });

  // ---------- Pagamentos dos meses passados (+ parte do mês atual) ----------
  const payments = [];
  const reserveBill = bills.find((b) => b.category === "RESERVA");
  for (const m of [CUR - 3, CUR - 2, CUR - 1]) {
    for (const b of bills) if (b.startMonth <= m && (b.endMonth == null || b.endMonth >= m)) payments.push({ groupId: gid, kind: "BILL", refId: b.id, month: m, paidById: b.payerId, paidAt: dateIn(m, b.dueDay) });
    for (const c of [nubank, inter, casa]) payments.push({ groupId: gid, kind: "INVOICE", refId: c.id, month: m, paidById: c.ownerId, paidAt: dateIn(m, c.dueDay) });
  }
  for (const title of ["Aluguel", "Reserva do casal", "Ajuda pra mãe", "Curso de inglês"]) {
    const b = bills.find((x) => x.title === title);
    payments.push({ groupId: gid, kind: "BILL", refId: b.id, month: CUR, paidById: b.payerId, paidAt: dateIn(CUR, b.dueDay) });
  }
  payments.push({ groupId: gid, kind: "INVOICE", refId: inter.id, month: CUR, paidById: bruno.id, paidAt: dateIn(CUR, 2) });
  await prisma.payment.createMany({ data: payments });

  // acertos entre o casal
  await prisma.settlement.createMany({
    data: [
      { groupId: gid, month: CUR - 2, fromId: bruno.id, toId: ana.id, amount: r(642.3), doneAt: dateIn(CUR - 1, 2) },
      { groupId: gid, month: CUR - 1, fromId: bruno.id, toId: ana.id, amount: r(518.75), doneAt: dateIn(CUR, 3) },
    ],
  });

  // ---------- Reserva e caixinhas ----------
  const chile = await prisma.reserveBox.create({ data: { groupId: gid, createdById: ana.id, name: "Viagem pro Chile", goal: r(14000), targetMonth: CUR + 8 } });
  const carro = await prisma.reserveBox.create({ data: { groupId: gid, createdById: bruno.id, name: "Troca do carro", goal: r(25000), targetMonth: CUR + 18 } });
  const mov = (userId, amount, description, m, extra = {}) => ({ groupId: gid, userId, amount: r(amount), description, date: dateIn(m, 8), ...extra });
  const reserve = [
    mov(ana.id, 12000, "Saldo inicial da reserva", CUR - 6),
    mov(bruno.id, 3000, "Bônus do trabalho", CUR - 4),
    mov(ana.id, -1850, "Conserto do carro", CUR - 2),
    mov(ana.id, 2500, "Separado para o Chile", CUR - 3, { boxId: chile.id }),
    mov(bruno.id, 1500, "Separado para o Chile", CUR - 1, { boxId: chile.id }),
    mov(bruno.id, 4000, "Venda da moto", CUR - 5, { boxId: carro.id }),
    mov(ana.id, 800, "13º adiantado", CUR, { boxId: carro.id }),
  ];
  for (const m of [CUR - 3, CUR - 2, CUR - 1, CUR]) {
    reserve.push(mov(ana.id, 1500, `${reserveBill.title} · ${label(m)}`, m, { billId: reserveBill.id, month: m }));
  }
  await prisma.reserveMovement.createMany({ data: reserve });

  // ---------- Planejamento ----------
  await prisma.plan.create({
    data: {
      groupId: gid, createdById: ana.id, kind: "VIAGEM", name: "Viagem pro Chile", scope: "GROUP",
      startMonth: CUR - 1, targetMonth: CUR + 8, cost: r(14000), saved: r(2500), monthlySpend: r(800),
      extras: [
        { id: "x1", label: "13º da Ana (2ª parcela)", amount: r(6250), month: CUR + 1, certain: true },
        { id: "x2", label: "PLR do Bruno", amount: r(4000), month: CUR + 3, certain: false },
      ],
      oneOffs: [{ id: "o1", label: "Passaporte e documentos", amount: r(520), month: CUR + 2 }],
      boxId: chile.id,
    },
  });
  await prisma.plan.create({
    data: {
      groupId: gid, createdById: bruno.id, kind: "COMPRA", name: "Bicicleta elétrica", scope: "ME",
      startMonth: CUR, targetMonth: CUR + 5, cost: r(7800), saved: 0, monthlySpend: r(300),
      extras: [{ id: "x1", label: "Freela extra", amount: r(1800), month: CUR + 1, certain: true }],
    },
  });

  // ---------- Alertas ----------
  await prisma.alert.createMany({
    data: [
      { groupId: gid, createdById: ana.id, message: "Renovar o seguro do apartamento", amount: r(680), dueDate: dateIn(CUR + 1, 15) },
      { groupId: gid, createdById: bruno.id, message: "Revisão dos 40 mil km do carro", amount: r(1200), dueDate: dateIn(CUR, 1) },
      { groupId: gid, createdById: ana.id, message: "Presente de aniversário do Caio", amount: r(200) },
      { groupId: gid, createdById: ana.id, message: "Matrícula do curso de inglês", amount: r(350), resolvedAt: dateIn(CUR - 1, 20) },
    ],
  });

  console.log(`Homologação criada (mês atual: ${label(CUR)}). Login: ${EMAIL_A} / ${PASSWORD} (ou ${EMAIL_B})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
