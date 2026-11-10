import { z } from "zod";

const cents = z.number({ invalid_type_error: "Valor inválido" }).int().min(0, "Valor não pode ser negativo").max(10_000_000_000);
const month = z.number().int().min(2000 * 12).max(2200 * 12);
const day = z.number().int().min(1, "Dia inválido").max(31, "Dia inválido");
const text = (max = 120) => z.string().trim().min(1, "Preencha o campo").max(max);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida");
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
/** "AAAA-MM-DD" -> meio-dia UTC (a data não muda em nenhum fuso do Brasil) */
export const dayToDate = (d: string) => new Date(`${d}T12:00:00.000Z`);

export const registerSchema = z.object({
  name: text(80),
  email: z.string().trim().toLowerCase().email("E-mail inválido").max(160),
  password: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres").max(200),
  invite: z.string().max(64).optional(),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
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
});

export const incomeSchema = z.object({
  userId: z.string().optional(),
  description: text(),
  amount: cents,
  startMonth: month,
  endMonth: month.nullable().optional(),
});

export const cardSchema = z.object({
  ownerId: z.string().optional(),
  bank: text(40),
  name: z.string().trim().max(40).default(""),
  color,
  closingDay: day,
  dueDay: day,
  limit: cents,
  housing: z.boolean().default(false),
  archived: z.boolean().default(false),
});

export const purchaseSchema = z.object({
  cardId: z.string().min(1, "Escolha o cartão"),
  description: text(),
  amount: cents.refine((v) => v > 0, "Informe o valor"),
  installments: z.number().int().min(1).max(72).default(1),
  firstMonth: month,
  recurring: z.boolean().default(false),
  endMonth: month.nullable().optional(),
  shared: z.boolean().default(false),
  purchasedAt: isoDay.transform(dayToDate).optional(),
});

export const importRowSchema = z.object({
  description: text(),
  /** valor desta parcela (ou da compra à vista) */
  amount: cents.refine((v) => v > 0, "Informe o valor"),
  date: isoDay,
  installment: z.number().int().min(1).max(72).default(1),
  installments: z.number().int().min(1).max(72).default(1),
});
export const importSchema = z.object({
  cardId: z.string().min(1, "Escolha o cartão"),
  invoiceMonth: month,
  shared: z.boolean().default(false),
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
});
