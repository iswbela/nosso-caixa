// Dados de demonstração (reproduz o painel de dezembro/2026).
// Uso: npm run db:seed   — cria os usuários demo se ainda não existirem.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const M = (y, m) => y * 12 + (m - 1);
const DEZ = M(2026, 12);
const r = (v) => Math.round(v * 100);

async function main() {
  const email1 = "demo@nossocaixa.app";
  if (await prisma.user.findUnique({ where: { email: email1 } })) {
    console.log("Dados demo já existem. Nada a fazer.");
    return;
  }
  const hash = await bcrypt.hash("demo12345", 12);
  const u1 = await prisma.user.create({ data: { name: "Pessoa 1", email: email1, passwordHash: hash } });
  const u2 = await prisma.user.create({ data: { name: "Esposa", email: "esposa@nossocaixa.app", passwordHash: hash } });

  const g = await prisma.group.create({
    data: {
      name: "Duo Finn",
      splitMode: "EQUAL",
      housingTarget: 30,
      reserveGoal: r(60000),
      members: {
        create: [
          { userId: u1.id, role: "OWNER", color: "#2563eb", dailyBudget: r(500) },
          { userId: u2.id, role: "MEMBER", color: "#f43f5e", dailyBudget: r(600) },
        ],
      },
    },
  });
  await prisma.user.updateMany({ where: { id: { in: [u1.id, u2.id] } }, data: { activeGroupId: g.id } });

  await prisma.income.createMany({
    data: [
      { groupId: g.id, userId: u1.id, description: "Salário", amount: r(28000), startMonth: DEZ - 6 },
      { groupId: g.id, userId: u2.id, description: "Salário", amount: r(22000), startMonth: DEZ - 6 },
    ],
  });

  const bill = (payerId, title, amount, dueDay, extra = {}) => ({
    groupId: g.id, payerId, title, amount: r(amount), dueDay, startMonth: DEZ - 2, ...extra,
  });
  await prisma.bill.createMany({
    data: [
      bill(u2.id, "Aluguel", 4800, 5, { shared: true, housing: true, category: "MORADIA", icon: "key" }),
      bill(u1.id, "Reserva", 4000, 5, { shared: true, category: "RESERVA", icon: "piggy" }),
      bill(u2.id, "Apartamento Vila Olímpia", 2332.54, 1, {
        shared: true, housing: true, estimated: true, category: "MORADIA", icon: "tool",
        note: "juros de obra de dezembro, débito na Caixa dia 01",
      }),
      bill(u1.id, "Condomínio", 1580, 5, { shared: true, housing: true, category: "MORADIA", icon: "building" }),
      bill(u1.id, "Luz", 340, 8, { shared: true, housing: true, category: "CASA", icon: "bolt" }),
      bill(u1.id, "Internet", 129.9, 8, { shared: true, housing: true, category: "CASA", icon: "wifi" }),
      bill(u1.id, "Ajuda pra família", 3000, 5, { category: "FAMILIA", icon: "heart" }),
      bill(u1.id, "Academia", 179.9, 10, { category: "SAUDE", icon: "heart" }),
      bill(u1.id, "Financiamento do carro", 3349.9, 15, { category: "TRANSPORTE", icon: "car" }),
    ],
  });

  const santander = await prisma.card.create({
    data: { groupId: g.id, ownerId: u1.id, bank: "Santander", name: "Unique", color: "#1f2023", design: "santander:unique", network: "mastercard", closingDay: 28, dueDay: 5, limit: r(41189.4) },
  });
  const itau = await prisma.card.create({
    data: { groupId: g.id, ownerId: u1.id, bank: "Itaú", name: "Cartão da casa", color: "#ec7000", design: "itau:laranja", network: "mastercard", closingDay: 5, dueDay: 12, limit: r(15000), housing: true },
  });

  const buy = (cardId, description, amount, firstMonth, extra = {}) => ({
    groupId: g.id, cardId, createdById: u1.id, description, amount: r(amount), firstMonth, ...extra,
  });
  await prisma.cardPurchase.createMany({
    data: [
      buy(santander.id, "Assinaturas (streaming e apps)", 199.7, DEZ - 3, { recurring: true }),
      buy(santander.id, "Compras de dezembro", 7800, DEZ),
      buy(santander.id, "Hotel das férias", 9100, DEZ + 1),
      buy(santander.id, "Móveis planejados", 9820, DEZ + 2),
      buy(itau.id, "Mercado", 1450, DEZ, { shared: true }),
      buy(itau.id, "Feira e hortifrúti", 420, DEZ, { shared: true }),
      buy(itau.id, "Farmácia", 280, DEZ, { shared: true }),
    ],
  });

  console.log("Demo criada. Login: demo@nossocaixa.app / demo12345 (ou esposa@nossocaixa.app)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
