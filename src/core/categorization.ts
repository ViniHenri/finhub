// Engine de categorização por regras (camada 1 — custo zero).
// Camadas: regras do usuário → regras aprendidas → IA (fallback, features/ai).

export interface MatchableRule {
  id: string;
  matcher: string; // texto já normalizado
  categoryId: string;
  priority: number;
}

const COMBINING_MARKS = new RegExp('[\\u0300-\\u036f]', 'g');

/** Normaliza descrição para matching: minúsculas, sem acentos, espaços colapsados. */
export function normalizeDescription(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .replace(/[^a-z0-9\s*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Encontra a primeira regra (menor priority) cujo matcher está contido na
 * descrição normalizada. Matcher com espaços exige a sequência completa.
 */
export function matchRule(description: string, rules: MatchableRule[]): MatchableRule | null {
  const normalized = normalizeDescription(description);
  if (!normalized) return null;
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  for (const rule of sorted) {
    if (rule.matcher && normalized.includes(rule.matcher)) return rule;
  }
  return null;
}

/**
 * Deriva um matcher "aprendível" de uma descrição: remove números (datas,
 * códigos, parcelas) e mantém o núcleo textual. "UBER *TRIP 8391" → "uber trip".
 */
export function deriveMatcher(description: string): string {
  return normalizeDescription(description)
    .replace(/\*/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
