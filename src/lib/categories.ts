// Categorias das compras do cartão. Regras puras (sem banco).
//
// A categoria de uma compra vem, nesta ordem:
//   1. da escolha feita só para ela (CardPurchase.category);
//   2. das palavras-chave do grupo (CategoryRule), criadas ao categorizar uma compra "e as parecidas";
//   3. das palavras-chave que já vêm com o app (BUILTIN_RULES);
//   4. assinatura sem palavra-chave vai para Assinaturas; o resto, Outros.

export const PURCHASE_CATEGORIES = [
  "MERCADO",
  "COMIDA",
  "TRANSPORTE",
  "CARRO",
  "FARMACIA",
  "SAUDE",
  "ROUPAS",
  "BELEZA",
  "CASA",
  "COMPRAS",
  "JOGOS",
  "LAZER",
  "PETS",
  "ASSINATURAS",
  "CONTAS",
  "EDUCACAO",
  "EMERGENCIA",
  "OUTROS",
] as const;
export type PurchaseCategory = (typeof PURCHASE_CATEGORIES)[number];

export const PURCHASE_CATEGORY_LABEL: Record<PurchaseCategory, string> = {
  MERCADO: "Mercado",
  COMIDA: "Comida e delivery",
  TRANSPORTE: "Transporte",
  CARRO: "Carro e gasolina",
  FARMACIA: "Farmácia",
  SAUDE: "Saúde",
  ROUPAS: "Roupas",
  BELEZA: "Beleza",
  CASA: "Casa",
  COMPRAS: "Compras online",
  JOGOS: "Jogos",
  LAZER: "Lazer e viagem",
  PETS: "Pets",
  ASSINATURAS: "Assinaturas",
  CONTAS: "Contas",
  EDUCACAO: "Educação",
  EMERGENCIA: "Emergência",
  OUTROS: "Outros",
};

/** Ícone de cada categoria (nomes de components/Icons). */
export const PURCHASE_CATEGORY_ICON: Record<PurchaseCategory, string> = {
  MERCADO: "cart",
  COMIDA: "food",
  TRANSPORTE: "car",
  CARRO: "fuel",
  FARMACIA: "pill",
  SAUDE: "heart",
  ROUPAS: "shirt",
  BELEZA: "sparkle",
  CASA: "home",
  COMPRAS: "box",
  JOGOS: "game",
  LAZER: "ticket",
  PETS: "paw",
  ASSINATURAS: "repeat",
  CONTAS: "receipt",
  EDUCACAO: "book",
  EMERGENCIA: "alert",
  OUTROS: "dots",
};

/**
 * Cor de cada categoria nos gráficos (variáveis --cat-* do globals.css, com tons próprios no tema escuro).
 * A cor segue a categoria, nunca a posição no ranking, e sempre aparece junto do ícone e do nome.
 */
export const PURCHASE_CATEGORY_COLOR = Object.fromEntries(
  PURCHASE_CATEGORIES.map((c) => [c, `var(--cat-${c.toLowerCase()})`]),
) as Record<PurchaseCategory, string>;

export function isPurchaseCategory(v: unknown): v is PurchaseCategory {
  return typeof v === "string" && (PURCHASE_CATEGORIES as readonly string[]).includes(v);
}

/**
 * Palavras-chave que já vêm com o app. A ordem importa: a primeira que casar vence
 * (ex.: "petrobras" está em Carro antes de "pet" em Pets; "99 food" antes de "99").
 * Cada palavra casa no começo de uma palavra da descrição: "pet" pega "Uniao Pet" e "Petz",
 * "iof" pega "IOF de Compra Internacional".
 */
export const BUILTIN_RULES: [string, PurchaseCategory][] = [
  // carro antes de pets e de transporte
  ["posto", "CARRO"], ["petrobras", "CARRO"], ["ipiranga", "CARRO"], ["shell", "CARRO"], ["combustivel", "CARRO"],
  ["auto pecas", "CARRO"], ["autopecas", "CARRO"], ["pedrinho auto", "CARRO"], ["bateria", "CARRO"], ["baterias", "CARRO"],
  ["pneu", "CARRO"], ["oficina", "CARRO"], ["lava jato", "CARRO"], ["detran", "CARRO"], ["sem parar", "CARRO"],
  ["conectcar", "CARRO"], ["veloe", "CARRO"], ["pedagio", "CARRO"], ["estacionamento", "CARRO"], ["multiplan", "CARRO"],
  ["estapar", "CARRO"],
  // comida (antes de "99" e "uber", que também são transporte)
  ["99 food", "COMIDA"], ["99food", "COMIDA"], ["uber eats", "COMIDA"], ["ifood", "COMIDA"], ["ze delivery", "COMIDA"],
  ["rappi", "COMIDA"], ["mcdonald", "COMIDA"], ["burger", "COMIDA"], ["hamburgueria", "COMIDA"], ["pizza", "COMIDA"],
  ["restaurante", "COMIDA"], ["lanchonete", "COMIDA"], ["padaria", "COMIDA"], ["cafe", "COMIDA"], ["coffee", "COMIDA"],
  ["starbucks", "COMIDA"], ["subway", "COMIDA"], ["outback", "COMIDA"], ["bar ", "COMIDA"], ["copos", "COMIDA"],
  ["acai", "COMIDA"], ["sorvete", "COMIDA"], ["cacau show", "COMIDA"], ["kopenhagen", "COMIDA"],
  // transporte
  ["uber", "TRANSPORTE"], ["99", "TRANSPORTE"], ["cabify", "TRANSPORTE"], ["indriver", "TRANSPORTE"], ["metro", "TRANSPORTE"],
  ["bhbus", "TRANSPORTE"], ["latam", "LAZER"], ["gol linhas", "LAZER"], ["azul linhas", "LAZER"],
  // farmácia (Araujo também vende energético: fica em Farmácia mesmo)
  ["araujo", "FARMACIA"], ["drogaria", "FARMACIA"], ["drogasil", "FARMACIA"], ["raia", "FARMACIA"], ["pacheco", "FARMACIA"],
  ["pague menos", "FARMACIA"], ["farmacia", "FARMACIA"], ["panvel", "FARMACIA"],
  // saúde
  ["hospital", "SAUDE"], ["clinica", "SAUDE"], ["laboratorio", "SAUDE"], ["hermes pardini", "SAUDE"], ["unimed", "SAUDE"],
  ["dentista", "SAUDE"], ["odonto", "SAUDE"], ["academia", "SAUDE"], ["smart fit", "SAUDE"], ["smartfit", "SAUDE"],
  ["gympass", "SAUDE"], ["wellhub", "SAUDE"], ["psicolog", "SAUDE"],
  // pets
  ["pet", "PETS"], ["petz", "PETS"], ["cobasi", "PETS"], ["veterinari", "PETS"], ["racao", "PETS"],
  // roupas
  ["enjoei", "ROUPAS"], ["renner", "ROUPAS"], ["riachuelo", "ROUPAS"], ["cea", "ROUPAS"], ["shein", "ROUPAS"],
  ["zara", "ROUPAS"], ["hering", "ROUPAS"], ["arezzo", "ROUPAS"], ["schutz", "ROUPAS"], ["centauro", "ROUPAS"],
  ["sbf comercio", "ROUPAS"], ["netshoes", "ROUPAS"], ["nike", "ROUPAS"], ["adidas", "ROUPAS"], ["rm sports", "ROUPAS"],
  ["fashion", "ROUPAS"], ["roupas", "ROUPAS"], ["calcados", "ROUPAS"], ["vestuario", "ROUPAS"], ["youcom", "ROUPAS"],
  ["marisa", "ROUPAS"], ["pernambucanas", "ROUPAS"], ["havaianas", "ROUPAS"],
  // beleza
  ["cosmetico", "BELEZA"], ["boticario", "BELEZA"], ["natura", "BELEZA"], ["sephora", "BELEZA"], ["make", "BELEZA"],
  ["maquiagem", "BELEZA"], ["perfumaria", "BELEZA"], ["salao", "BELEZA"], ["barbearia", "BELEZA"], ["beleza", "BELEZA"],
  ["eudora", "BELEZA"], ["quem disse berenice", "BELEZA"], ["oceane", "BELEZA"],
  // mercado
  ["supermercado", "MERCADO"], ["mercado", "MERCADO"], ["epa", "MERCADO"], ["bh supermercados", "MERCADO"], ["verdemar", "MERCADO"],
  ["carrefour", "MERCADO"], ["assai", "MERCADO"], ["atacadao", "MERCADO"], ["pao de acucar", "MERCADO"], ["sacolao", "MERCADO"],
  ["hortifruti", "MERCADO"], ["extra ", "MERCADO"], ["dia brasil", "MERCADO"],
  // jogos (PayPal quase sempre é jogo; o IOF de compra internacional vem junto)
  ["paypal", "JOGOS"], ["iof", "JOGOS"], ["roblox", "JOGOS"], ["steam", "JOGOS"], ["valorant", "JOGOS"], ["riot", "JOGOS"],
  ["playstation", "JOGOS"], ["sony", "JOGOS"], ["xbox", "JOGOS"], ["nintendo", "JOGOS"],
  ["epic games", "JOGOS"], ["blizzard", "JOGOS"], ["garena", "JOGOS"], ["nuuvem", "JOGOS"], ["hoyoverse", "JOGOS"],
  ["google play", "JOGOS"],
  // assinaturas
  ["netflix", "ASSINATURAS"], ["spotify", "ASSINATURAS"], ["apple com", "ASSINATURAS"], ["amazon prime", "ASSINATURAS"],
  ["amazonprime", "ASSINATURAS"], ["amazon ad free", "ASSINATURAS"], ["prime video", "ASSINATURAS"], ["disney", "ASSINATURAS"],
  ["hbo", "ASSINATURAS"], ["max com", "ASSINATURAS"], ["globoplay", "ASSINATURAS"], ["youtube", "ASSINATURAS"],
  ["deezer", "ASSINATURAS"], ["crunchyroll", "ASSINATURAS"], ["paramount", "ASSINATURAS"], ["icloud", "ASSINATURAS"],
  ["chatgpt", "ASSINATURAS"], ["openai", "ASSINATURAS"], ["canva", "ASSINATURAS"],
  // contas
  ["boleto", "CONTAS"], ["claro", "CONTAS"], ["vivo", "CONTAS"], ["tim ", "CONTAS"], ["oi ", "CONTAS"], ["cemig", "CONTAS"],
  ["copasa", "CONTAS"], ["gasmig", "CONTAS"], ["condominio", "CONTAS"], ["aluguel", "CONTAS"], ["seguro", "CONTAS"],
  ["internet", "CONTAS"], ["energia", "CONTAS"],
  // lazer e viagem
  ["airbnb", "LAZER"], ["booking", "LAZER"], ["hotel", "LAZER"], ["pousada", "LAZER"], ["decolar", "LAZER"], ["123milhas", "LAZER"],
  ["ticketmaster", "LAZER"], ["sympla", "LAZER"], ["ingresso", "LAZER"], ["eventim", "LAZER"], ["cinema", "LAZER"],
  ["cinemark", "LAZER"], ["show", "LAZER"], ["parque", "LAZER"],
  // casa
  ["leroy", "CASA"], ["tok stok", "CASA"], ["tokstok", "CASA"], ["camicado", "CASA"], ["etna", "CASA"], ["havan", "CASA"],
  ["casas bahia", "CASA"], ["magazine luiza", "CASA"], ["magalu", "CASA"], ["ferragens", "CASA"], ["material de construcao", "CASA"],
  // compras online
  ["amazon", "COMPRAS"], ["mercado livre", "COMPRAS"], ["mercadolivre", "COMPRAS"], ["shopee", "COMPRAS"], ["aliexpress", "COMPRAS"],
  ["temu", "COMPRAS"], ["kabum", "COMPRAS"],
  // educação
  ["udemy", "EDUCACAO"], ["alura", "EDUCACAO"], ["duolingo", "EDUCACAO"], ["escola", "EDUCACAO"], ["faculdade", "EDUCACAO"],
  ["curso", "EDUCACAO"], ["livraria", "EDUCACAO"],
];

/** Minúsculas, sem acento e só letras e números separados por um espaço. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A palavra-chave aparece começando numa palavra da descrição (já normalizadas). */
function hit(text: string, keyword: string) {
  const k = normalize(keyword);
  if (!k) return false;
  // palavra-chave com espaço no fim ("bar ", "tim ") só casa a palavra inteira
  const whole = /\s$/.test(keyword);
  return ` ${text} `.includes(` ${k}${whole ? " " : ""}`);
}

export interface CategoryRuleIn {
  keyword: string;
  category: string;
  /** subcategoria do grupo que a palavra-chave também dá (dentro de `category`) */
  subcategoryId?: string | null;
}

/** Categoria e subcategoria que as regras dão para a descrição (sem olhar a escolha feita na compra). */
export function ruleMatch(description: string, rules: CategoryRuleIn[] = [], recurring = false): { category: PurchaseCategory; subcategoryId: string | null } {
  const text = normalize(description);
  // regras do grupo: a palavra mais comprida vence ("araujo loja" antes de "araujo")
  const own = [...rules].sort((a, b) => normalize(b.keyword).length - normalize(a.keyword).length);
  for (const r of own) if (isPurchaseCategory(r.category) && hit(text, r.keyword)) return { category: r.category, subcategoryId: r.subcategoryId ?? null };
  for (const [k, c] of BUILTIN_RULES) if (hit(text, k)) return { category: c, subcategoryId: null };
  return { category: recurring ? "ASSINATURAS" : "OUTROS", subcategoryId: null };
}

/** Categoria que as regras dão para a descrição (sem olhar a escolha feita na compra). */
export function ruleCategory(description: string, rules: CategoryRuleIn[] = [], recurring = false): PurchaseCategory {
  return ruleMatch(description, rules, recurring).category;
}

type Categorizable = { description: string; category?: string | null; subcategoryId?: string | null; recurring?: boolean };

/** Categoria final da compra: a escolhida para ela ou a das regras. */
export function categoryOf(p: Categorizable, rules: CategoryRuleIn[] = []): PurchaseCategory {
  if (isPurchaseCategory(p.category)) return p.category;
  return ruleCategory(p.description, rules, p.recurring ?? false);
}

/**
 * Subcategoria final da compra: a escolhida junto com a categoria dela ou a da palavra-chave do grupo.
 * Uma categoria escolhida só para a compra vence a palavra-chave inteira, subcategoria incluída.
 */
export function subcategoryOf(p: Categorizable, rules: CategoryRuleIn[] = []): string | null {
  if (isPurchaseCategory(p.category)) return p.subcategoryId ?? null;
  return ruleMatch(p.description, rules, p.recurring ?? false).subcategoryId;
}

/**
 * Palavra-chave sugerida para "as compras parecidas": o nome da loja, sem o prefixo
 * de Pix/Boleto no crédito, sem o que vem depois do "*" e sem números.
 * "Enjoei *Taisla Regina" -> "enjoei"; "Pix no Crédito - Uniao Pet Participacoes S.a." -> "uniao pet participacoes".
 */
export function suggestKeyword(description: string): string {
  let s = description.replace(/^(pix|boleto)\s+no\s+cr[eé]dito\s*-\s*/i, "");
  s = s.replace(/^iof\s+de\s+.*/i, "iof");
  const star = s.indexOf("*");
  if (star > 0) s = s.slice(0, star);
  // palavras seguidas, para a palavra-chave aparecer igualzinha na descrição:
  // para no primeiro número ou palavra de ligação ("Pay2all Instituicao de Pagamento" -> "pay2all instituicao")
  const stop = new Set(["s", "a", "sa", "ltda", "me", "eireli", "com", "br", "www", "de", "da", "do", "das", "dos", "e"]);
  const out: string[] = [];
  for (const w of normalize(s).split(" ")) {
    if (!w || /^\d+$/.test(w) || stop.has(w) || out.length === 3) break;
    if (out[out.length - 1] === w) break; // "Uber Uber" -> "uber"
    out.push(w);
  }
  return out.join(" ");
}
