import { z } from "zod";
import { DASH_WIDGETS, RESERVE_PLAN_RE } from "./widgets.ts";
import { CARD_NETWORKS, isDesignKey } from "./card-designs.ts";
import { PLAN_KINDS } from "./plan.ts";
import { CURRENCIES } from "./fx.ts";
import { PURCHASE_CATEGORIES, normalize } from "./categories.ts";

const cents = z.number({ invalid_type_error: "Valor inválido" }).int().min(0, "Valor não pode ser negativo").max(10_000_000_000);
const month = z.number().int().min(2000 * 12).max(2200 * 12);
const day = z.number().int().min(1, "Dia inválido").max(31, "Dia inválido");
const text = (max = 120) => z.string().trim().min(1, "Preencha o campo").max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida");
/** Parte da outra pessoa num gasto dividido: meio a meio ou tudo dela. */
const splitPercent = z.union([z.literal(50), z.literal(100)], { errorMap: () => ({ message: "A divisão pode ser 50% ou 100%" }) });
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
/** Foto já reduzida no navegador (256 px): uma imagem pequena em data URL. */
const photo = z
  .string()
  .max(120_000, "A foto ficou grande demais")
  .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, "Foto inválida");
/** "AAAA-MM-DD" -> meio-dia UTC (a data não muda em nenhum fuso do Brasil) */
export const dayToDate = (d: string) => new Date(`${d}T12:00:00.000Z`);

export const registerSchema = z.object({
  name: text(80),
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(160),
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres").max(200),
  invite: z.string().max(64).optional(),
  remember: z.boolean().optional(),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
  remember: z.boolean().optional(),
});

export const groupSchema = z.object({ name: text(60) });
export const groupUpdateSchema = z.object({
  name: text(60).optional(),
  splitMode: z.enum(["INCOME", "EQUAL", "CUSTOM"]).optional(),
  housingTarget: z.number().int().min(1).max(100).optional(),
  reserveGoal: cents.optional(),
});
export const memberUpdateSchema = z.object({
  color: color.optional(),
  sharePercent: z.number().min(0).max(100).optional(),
  dailyBudget: cents.optional(),
  /** mês a partir do qual contar entradas e despesas; null volta ao automático */
  trackingStart: z.number().int().min(2000 * 12).max(2100 * 12).nullable().optional(),
  dashboardCards: z
    .array(z.union([z.enum(DASH_WIDGETS), z.string().regex(RESERVE_PLAN_RE)]))
    .length(2)
    .refine(([a, b]) => a === "oculto" || a !== b, "Escolha cards diferentes para os dois espaços")
    .optional(),
});

export const incomeSchema = z.object({
  userId: z.string().optional(),
  description: text(),
  amount: cents,
  startMonth: month,
  endMonth: month.nullable().optional(),
  thirteenth: z.boolean().optional(),
  thirteenthMode: z.enum(["DECEMBER", "SPLIT"]).optional(),
  excludeFromSplit: z.boolean().optional(),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");

export const terminationSchema = z.object({
  kind: z.enum(["SEM_JUSTA_CAUSA", "ACORDO", "PEDIDO", "JUSTA_CAUSA"]),
  date: isoDate,
  /** último mês do app em que o salário ainda entra */
  lastSalaryMonth: month,
  items: z
    .array(
      z.object({
        description: text(),
        amount: cents,
        startMonth: month,
        endMonth: month,
      }),
    )
    .max(20),
});

export const cardSchema = z.object({
  ownerId: z.string().optional(),
  bank: text(40),
  name: z.string().trim().max(40).default(""),
  color,
  design: z.string().max(40).refine(isDesignKey, "Versão de cartão inválida").default(""),
  network: z.enum(CARD_NETWORKS).default(""),
  last4: z.string().regex(/^(\d{4})?$/, "Informe os 4 últimos dígitos").default(""),
  closingDay: day,
  dueDay: day,
  limit: cents,
  housing: z.boolean().default(false),
  archived: z.boolean().default(false),
});

/** Uma pessoa com quem a compra é dividida: do grupo (userId) ou de fora (contactId). */
export const splitRowSchema = z
  .object({
    contactId: z.string().min(1).nullable().default(null),
    userId: z.string().min(1).nullable().default(null),
    weight: z.number().int().min(0).max(99).default(1),
    amount: cents.default(0),
  })
  .refine((s) => Boolean(s.contactId) !== Boolean(s.userId), "Cada parte da divisão precisa de uma pessoa");

export const purchaseSchema = z.object({
  cardId: z.string().min(1, "Escolha o cartão"),
  description: text(),
  amount: cents.refine((v) => v > 0, "Informe o valor"),
  installments: z.number().int().min(1).max(72).default(1),
  firstMonth: month,
  recurring: z.boolean().default(false),
  endMonth: month.nullable().optional(),
  shared: z.boolean().default(false),
  /** atalho do chat e da importação: dividir com uma pessoa de fora, meio a meio ou tudo dela */
  contactId: z.string().min(1).nullable().optional(),
  contactPercent: splitPercent.optional(),
  /** divisão com várias pessoas: quando vem, substitui as pessoas que já estavam na compra */
  splitMode: z.enum(["EQUAL", "SHARES", "VALUES"]).optional(),
  ownerWeight: z.number().int().min(0).max(99).optional(),
  splits: z.array(splitRowSchema).max(30, "Pessoas demais na divisão").optional(),
  /** só controle: não soma na fatura (o valor já está em outra compra dela) */
  offInvoice: z.boolean().optional(),
  purchasedAt: isoDay.transform(dayToDate).optional(),
  /** categoria escolhida só para esta compra; null volta para a das palavras-chave */
  category: z.enum(PURCHASE_CATEGORIES).nullable().optional(),
  /** subcategoria do grupo escolhida para esta compra; quando vem, a categoria passa a ser a dela */
  subcategoryId: z.string().min(1).nullable().optional(),
});

/** Palavra-chave do grupo: compras com ela na descrição caem na categoria. */
export const categoryRuleSchema = z.object({
  keyword: z
    .string()
    .transform(normalize)
    .refine((v) => v.length >= 2, "Escreva ao menos 2 letras")
    .refine((v) => v.length <= 60, "Palavra-chave longa demais"),
  category: z.enum(PURCHASE_CATEGORIES),
  /** subcategoria do grupo dentro de `category` (opcional) */
  subcategoryId: z.string().min(1).nullable().optional(),
});

/** Subcategoria criada pelo grupo dentro de uma categoria das compras. */
export const subcategorySchema = z.object({ category: z.enum(PURCHASE_CATEGORIES), name: text(40) });

export const contactSchema = z.object({
  name: text(60),
  defaultPercent: splitPercent.default(50),
  photo: photo.nullable().optional(),
});

export const importRowSchema = z.object({
  description: text(),
  /** valor desta parcela (ou da compra à vista) */
  amount: cents.refine((v) => v > 0, "Informe o valor"),
  date: isoDay,
  installment: z.number().int().min(1).max(72).default(1),
  installments: z.number().int().min(1).max(72).default(1),
  shared: z.boolean().default(false),
  contactId: z.string().min(1).nullable().default(null),
  contactPercent: splitPercent.default(50),
});
export const importSchema = z.object({
  cardId: z.string().min(1, "Escolha o cartão"),
  invoiceMonth: month,
  fileName: z.string().trim().max(160).default("fatura"),
  format: z.enum(["csv", "ofx"]).default("csv"),
  /** false = só confere duplicados; true = grava */
  commit: z.boolean(),
  rows: z.array(importRowSchema).min(1, "Nenhum gasto selecionado").max(1000, "Arquivo grande demais (máx. 1000 lançamentos)"),
});

export const CATEGORIES = ["MORADIA", "CASA", "PESSOAL", "RESERVA", "FAMILIA", "SAUDE", "EDUCACAO", "TRANSPORTE", "OUTROS"] as const;
export const ICONS = ["receipt", "key", "building", "home", "bolt", "wifi", "water", "flame", "card", "piggy", "heart", "car", "book", "cart", "tool"] as const;

export const billSchema = z.object({
  payerId: z.string().optional(),
  title: text(),
  amount: cents,
  dueDay: day,
  category: z.enum(CATEGORIES).default("OUTROS"),
  shared: z.boolean().default(false),
  housing: z.boolean().default(false),
  estimated: z.boolean().default(false),
  icon: z.enum(ICONS).default("receipt"),
  note: z.string().trim().max(200).nullable().optional(),
  startMonth: month,
  endMonth: month.nullable().optional(),
});

export const importUndoSchema = z.object({ undone: z.boolean() });

export const paymentSchema = z.object({
  kind: z.enum(["BILL", "INVOICE"]),
  refId: z.string().min(1),
  month,
  paid: z.boolean(),
});

export const settlementSchema = z.object({
  month,
  fromId: z.string().min(1),
  toId: z.string().min(1),
  amount: cents,
  done: z.boolean(),
});

export const reserveSchema = z.object({
  amount: z.number().int().refine((v) => v !== 0, "Informe o valor"),
  description: text(),
  /** caixinha; vazio = reserva geral */
  boxId: z.string().min(1).nullable().optional(),
});

/** Caixinha da reserva: uma parte guardada para um objetivo. */
export const boxSchema = z.object({
  name: text(60),
  goal: cents.default(0),
  targetMonth: month.nullable().optional(),
});

// Planejamento
const planRow = { id: z.string().min(1).max(40), label: text(60), amount: cents.refine((v) => v > 0, "Informe o valor"), month };
const planId = z.string().min(1).max(40);
const currency = z.enum(CURRENCIES);
/** Orçamento detalhado: itens na moeda em que são cobrados e opções de intercâmbio. */
const planDetails = z.object({
  days: z.number().int().min(0).max(1100).default(0),
  items: z
    .array(z.object({ id: planId, label: text(60), amount: cents.refine((v) => v > 0, "Informe o valor"), currency, per: z.enum(["TOTAL", "DAY", "WEEK"]) }))
    .max(30)
    .default([]),
  options: z
    .array(
      z.object({
        id: planId,
        destination: text(60),
        agency: z.string().trim().max(60).default(""),
        weeks: z.number().int().min(1, "Informe as semanas").max(156),
        currency,
        price: cents.refine((v) => v > 0, "Informe o preço"),
      }),
    )
    .max(40)
    .default([]),
  chosenId: planId.nullable().default(null),
  marginBps: z.number().int().min(0).max(3000).default(0),
});
export const planSchema = z.object({
  kind: z.enum(PLAN_KINDS).default("VIAGEM"),
  name: text(60),
  scope: z.enum(["ME", "GROUP"]).default("GROUP"),
  targetMonth: month,
  /** null = ainda não sabe quanto vai custar */
  cost: cents.nullable().default(null),
  saved: cents.default(0),
  monthlySpend: cents.default(0),
  extras: z.array(z.object({ ...planRow, certain: z.boolean() })).max(30).default([]),
  oneOffs: z.array(z.object(planRow)).max(30).default([]),
  details: planDetails.nullable().default(null),
  countLikely: z.boolean().optional(),
  /** caixinha existente a vincular (null desvincula) */
  boxId: z.string().min(1).nullable().optional(),
  /** cria uma caixinha com o nome e a meta do plano */
  createBox: z.boolean().optional(),
});
/** Edição: só o que for enviado muda (sem valores padrão). */
export const planUpdateSchema = z.object({
  kind: z.enum(PLAN_KINDS).optional(),
  name: text(60).optional(),
  scope: z.enum(["ME", "GROUP"]).optional(),
  targetMonth: month.optional(),
  cost: cents.nullable().optional(),
  saved: cents.optional(),
  monthlySpend: cents.optional(),
  extras: z.array(z.object({ ...planRow, certain: z.boolean() })).max(30).optional(),
  oneOffs: z.array(z.object(planRow)).max(30).optional(),
  details: planDetails.nullable().optional(),
  countLikely: z.boolean().optional(),
  boxId: z.string().min(1).nullable().optional(),
  createBox: z.boolean().optional(),
  snapshot: z.object({ total: z.number().int(), cards: z.record(z.string().regex(/^\d+$/), z.number().int()) }).optional(),
});

// Open Finance (Pluggy)
export const bankConnectionSchema = z.object({
  itemId: z.string().trim().uuid("Cole o id do item da Pluggy (formato de UUID)"),
  label: z.string().trim().max(60).default(""),
});
export const bankLinkSchema = z.object({
  cardId: z.string().min(1, "Escolha o cartão"),
  /** null desvincula o cartão */
  connectionId: z.string().min(1).nullable(),
  accountId: z.string().trim().min(1).max(80).optional(),
  /** a partir de quando trazer as compras */
  syncFrom: isoDay.transform(dayToDate).optional(),
});

/** Alerta de gasto futuro: só aviso, não entra nas contas. `dueDate` vazio = sem data limite. */
export const alertSchema = z.object({
  message: text(200),
  amount: cents.default(0),
  dueDate: isoDay.nullable().optional(),
  resolved: z.boolean().optional(),
});
