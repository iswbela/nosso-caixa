// Catálogo de aparências de cartão (estilo carteira do celular): banco -> versões.
// O cartão guarda a chave "banco:versao" em `design`; vazio = cartão genérico pintado com `color`.

export interface CardMark {
  /** texto do logotipo (ex.: "nu", "itaú") */
  text: string;
  weight?: number;
  italic?: boolean;
  /** letter-spacing em em */
  spacing?: number;
  /** tamanho relativo ao padrão (1 = normal) */
  scale?: number;
  /** logotipo dentro de um quadradinho colorido (ex.: itaú) */
  badge?: { bg: string; fg: string };
}

export interface CardDesign {
  id: string;
  label: string;
  /** background CSS do cartão */
  bg: string;
  /** cor do texto sobre o cartão */
  fg: string;
  /** cor sólida que representa o cartão em bolinhas e listas */
  dot: string;
  /** bandeira em tons de cinza (cartões premium) */
  mono?: boolean;
  /** troca o logotipo do banco nesta versão */
  mark?: Partial<CardMark>;
}

export interface CardBank {
  id: string;
  name: string;
  mark: CardMark;
  designs: CardDesign[];
}

const d = (id: string, label: string, bg: string, dot: string, extra: Partial<CardDesign> = {}): CardDesign => ({ id, label, bg, dot, fg: "#fff", ...extra });
const grad = (a: string, b: string, angle = 100) => `linear-gradient(${angle}deg, ${a}, ${b})`;

export const CARD_BANKS: CardBank[] = [
  {
    id: "nubank",
    name: "Nubank",
    mark: { text: "nu", weight: 800, spacing: -0.04, scale: 1.5 },
    designs: [
      d("roxo", "Roxo", "#820ad1", "#820ad1"),
      d("ultravioleta", "Ultravioleta", grad("#4a1a70", "#210836"), "#3b1260", { mono: true }),
      d("platinum", "Platinum", grad("#6d6875", "#3a3640"), "#5a5560", { mono: true }),
    ],
  },
  {
    id: "itau",
    name: "Itaú",
    mark: { text: "itaú", weight: 800, spacing: -0.02, scale: 0.8, badge: { bg: "#1c2f8f", fg: "#fff" } },
    designs: [
      d("laranja", "Laranja", "#ec7000", "#ec7000"),
      d("uniclass", "Uniclass", grad("#1d3fa8", "#0f2466"), "#1c3a9c", { mark: { badge: { bg: "#ec7000", fg: "#fff" } } }),
      d("personnalite", "Personnalité", grad("#26262b", "#0d0d10"), "#1f1f24", { mono: true, mark: { badge: { bg: "#b8975a", fg: "#16161a" } } }),
    ],
  },
  {
    id: "bradesco",
    name: "Bradesco",
    mark: { text: "bradesco", weight: 700, spacing: -0.02 },
    designs: [
      d("vermelho", "Vermelho", grad("#d6093a", "#a80729"), "#cc092f"),
      d("prime", "Prime", grad("#1b2a55", "#0b1330"), "#16234a", { mono: true }),
    ],
  },
  {
    id: "santander",
    name: "Santander",
    mark: { text: "Santander", weight: 700, spacing: -0.02 },
    designs: [
      d("vermelho", "Vermelho", "#ec0000", "#ec0000"),
      d("select", "Select", grad("#4a4d52", "#232528"), "#3a3d42", { mono: true }),
      d("unique", "Unique", grad("#232326", "#08080a"), "#1f2023", { mono: true }),
    ],
  },
  {
    id: "bb",
    name: "Banco do Brasil",
    mark: { text: "BB", weight: 800, spacing: -0.02, scale: 1.2 },
    designs: [
      d("amarelo", "Amarelo", "#fbe100", "#e6c800", { fg: "#0a3a94" }),
      d("azul", "Azul", grad("#1454c4", "#0a2f7a"), "#0f47b0"),
      d("preto", "Preto", grad("#26262a", "#0b0b0d"), "#1f1f23", { mono: true }),
    ],
  },
  {
    id: "caixa",
    name: "Caixa",
    mark: { text: "CAIXA", weight: 800, italic: true, spacing: 0.01 },
    designs: [
      d("azul", "Azul", grad("#0a6fc2", "#004a8f"), "#005ca9"),
      d("preto", "Preto", grad("#26262a", "#0b0b0d"), "#1f1f23", { mono: true }),
    ],
  },
  {
    id: "inter",
    name: "Inter",
    mark: { text: "inter", weight: 800, spacing: -0.03, scale: 1.15 },
    designs: [
      d("laranja", "Laranja", "#ff7a00", "#ff7a00"),
      d("black", "Black", grad("#262626", "#0a0a0a"), "#1c1c1c", { mono: true }),
    ],
  },
  {
    id: "c6",
    name: "C6 Bank",
    mark: { text: "C6BANK", weight: 700, spacing: 0.08, scale: 0.9 },
    designs: [
      d("carbon", "Carbon", grad("#2a2a2c", "#0c0c0d"), "#1c1c1e", { mono: true }),
      d("grafite", "Grafite", grad("#6b6e73", "#3c3e42"), "#55585d", { mono: true }),
    ],
  },
  {
    id: "xp",
    name: "XP",
    mark: { text: "XP", weight: 800, spacing: 0.02, scale: 1.2 },
    designs: [d("preto", "Preto", grad("#222224", "#060607"), "#19191b", { mono: true })],
  },
  {
    id: "btg",
    name: "BTG Pactual",
    mark: { text: "btg pactual", weight: 700, spacing: -0.01, scale: 0.95 },
    designs: [
      d("azul", "Azul", grad("#12305e", "#06152e"), "#0f2850", { mono: true }),
      d("black", "Black", grad("#232326", "#08080a"), "#1c1c1f", { mono: true }),
    ],
  },
  {
    id: "picpay",
    name: "PicPay",
    mark: { text: "PicPay", weight: 800, spacing: -0.02 },
    designs: [
      d("verde", "Verde", "#11c76f", "#11c76f"),
      d("preto", "Preto", grad("#232326", "#08080a"), "#1c1c1f", { mono: true }),
    ],
  },
  {
    id: "mercadopago",
    name: "Mercado Pago",
    mark: { text: "mercado pago", weight: 700, spacing: -0.02, scale: 0.95 },
    designs: [
      d("azul", "Azul", "#00a6e8", "#009ee3"),
      d("preto", "Preto", grad("#232326", "#08080a"), "#1c1c1f", { mono: true }),
    ],
  },
  {
    id: "neon",
    name: "Neon",
    mark: { text: "neon", weight: 800, spacing: -0.03, scale: 1.15 },
    designs: [d("azul", "Azul", grad("#00c8e6", "#0a8fd6"), "#00b4dc")],
  },
];

export const CARD_NETWORKS = ["", "mastercard", "visa", "elo", "amex"] as const;
export type CardNetwork = (typeof CARD_NETWORKS)[number];
export const NETWORK_LABELS: Record<CardNetwork, string> = { "": "Sem bandeira", mastercard: "Mastercard", visa: "Visa", elo: "Elo", amex: "American Express" };

export const designKey = (bankId: string, designId: string) => `${bankId}:${designId}`;

export function findBank(bankId: string) {
  return CARD_BANKS.find((b) => b.id === bankId);
}

/** Banco e versão de uma chave "banco:versao"; undefined se a chave não existe (mais). */
export function parseDesign(key: string | null | undefined) {
  if (!key) return undefined;
  const [bankId, designId] = key.split(":");
  const bank = findBank(bankId);
  const design = bank?.designs.find((x) => x.id === designId);
  return bank && design ? { bank, design } : undefined;
}

export const isDesignKey = (key: string) => key === "" || parseDesign(key) !== undefined;

export interface CardLook {
  bg: string;
  fg: string;
  mono: boolean;
  mark: CardMark;
}

/** Aparência final do cartão: a do catálogo ou, sem `design`, a cor escolhida com o nome do banco. */
export function cardLook(c: { design?: string | null; color: string; bank: string }): CardLook {
  const found = parseDesign(c.design);
  if (found) {
    const { bank, design } = found;
    return { bg: design.bg, fg: design.fg, mono: !!design.mono, mark: { ...bank.mark, ...design.mark } };
  }
  return {
    bg: `linear-gradient(100deg, ${c.color}, color-mix(in srgb, ${c.color} 72%, #000))`,
    fg: "#fff",
    mono: false,
    mark: { text: c.bank, weight: 700, spacing: -0.02 },
  };
}
