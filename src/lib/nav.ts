// Telas do app: menu lateral, abas do celular e a escolha de quais abas aparecem.

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** nome curto e ícone usados na barra de abas do celular */
  short: string;
  tabIcon?: string;
}

export const MENU: NavItem[] = [
  { href: "/", label: "Visão geral", icon: "grid", short: "Início", tabIcon: "home" },
  { href: "/fluxo", label: "Fluxo de caixa", icon: "flow", short: "Fluxo" },
  { href: "/cartoes", label: "Cartões", icon: "card", short: "Cartões" },
  { href: "/categorias", label: "Categorias", icon: "pie", short: "Categorias" },
  { href: "/planejamento", label: "Planejamento", icon: "target", short: "Planos" },
  { href: "/importar", label: "Importar fatura", icon: "upload", short: "Importar" },
  { href: "/pessoas", label: "Pessoas", icon: "users", short: "Pessoas" },
  { href: "/casa", label: "Nossa casa", icon: "building", short: "Casa" },
  { href: "/reserva", label: "Nossa reserva", icon: "safe", short: "Reserva" },
];

export const SETTINGS: NavItem[] = [
  { href: "/renda", label: "Nossa renda", icon: "wallet", short: "Renda" },
  { href: "/contas", label: "Contas da casa", icon: "home", short: "Contas" },
];

export const ALL_SCREENS = [...MENU, ...SETTINGS];

/** Quantas abas cabem na barra do celular, ao lado do botão +. */
export const MAX_TABS = 4;
export const DEFAULT_TABS = ["/", "/fluxo", "/cartoes", "/casa"];
export const TABS_COOKIE = "nc_tabs";

/** Lê a escolha salva (hrefs separados por vírgula); sem escolha válida, volta ao padrão. */
export function parseTabs(raw: string | undefined | null): string[] {
  if (!raw) return DEFAULT_TABS;
  const valid = new Set(ALL_SCREENS.map((i) => i.href));
  const tabs = [...new Set(decodeURIComponent(raw).split(","))].filter((h) => valid.has(h)).slice(0, MAX_TABS);
  return tabs.length ? tabs : DEFAULT_TABS;
}
