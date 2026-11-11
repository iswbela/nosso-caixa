/** minúsculas e sem acentos, para comparar textos digitados com descrições */
export function foldText(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * Verdadeiro se `text` contém todas as palavras de `query`, em qualquer ordem,
 * ignorando maiúsculas e acentos. Busca vazia aceita tudo.
 */
export function matchesQuery(text: string, query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const t = foldText(text);
  return words.every((w) => t.includes(w));
}
