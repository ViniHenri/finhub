// Interface do provider de IA — o domínio não conhece Anthropic/OpenAI.
// Implementação concreta em src/lib/ai/claude.ts; trocar de provider é um arquivo.

export interface CategorizeItem {
  id: string;
  description: string;
}

export interface CategorizeCategory {
  id: string;
  name: string;
  kind: 'income' | 'expense';
}

export interface CategorizeResult {
  id: string;
  categoryId: string | null;
  confidence: number; // 0–1
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiProvider {
  /** Categoriza um LOTE em uma única chamada (custo controlado). */
  categorize(items: CategorizeItem[], categories: CategorizeCategory[]): Promise<CategorizeResult[]>;
  /** Chat com contexto financeiro; retorna stream de texto. */
  chatStream(messages: ChatMessage[], systemContext: string): Promise<ReadableStream<Uint8Array>>;
}
