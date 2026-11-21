// Cores das pessoas de fora do grupo: a mesma pessoa tem a mesma cor em todas as telas
// (a posição dela na lista em ordem alfabética, igual à tela Pessoas).

export const CONTACT_COLORS = ["#8b5cf6", "#0891b2", "#db2777", "#65a30d", "#f59e0b", "#2563eb"];

export const contactColor = (index: number) => CONTACT_COLORS[Math.max(0, index) % CONTACT_COLORS.length];
