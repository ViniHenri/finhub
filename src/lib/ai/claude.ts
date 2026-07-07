import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import type {
  AiProvider, CategorizeCategory, CategorizeItem, CategorizeResult, ChatMessage,
} from '@/core/ai/provider';

// Lote barato para categorização; modelo mais capaz para conversa.
const BATCH_MODEL = process.env.AI_MODEL_BATCH ?? 'claude-haiku-4-5-20251001';
const CHAT_MODEL = process.env.AI_MODEL_CHAT ?? 'claude-sonnet-5';

function client(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY não configurada');
  return new Anthropic({ apiKey });
}

export const claudeProvider: AiProvider = {
  async categorize(items: CategorizeItem[], categories: CategorizeCategory[]): Promise<CategorizeResult[]> {
    if (items.length === 0) return [];
    const anthropic = client();

    const categoriesList = categories.map((c) => `- ${c.id} :: ${c.name} (${c.kind})`).join('\n');
    const itemsList = items.map((i) => `- ${i.id} :: ${i.description}`).join('\n');

    const response = await anthropic.messages.create({
      model: BATCH_MODEL,
      max_tokens: 2048,
      system:
        'Você categoriza transações financeiras brasileiras. Responda APENAS com JSON válido, sem markdown: ' +
        '[{"id":"...","categoryId":"...|null","confidence":0.0}]. ' +
        'Use null quando nenhuma categoria for adequada. confidence entre 0 e 1.',
      messages: [
        {
          role: 'user',
          content: `Categorias disponíveis (id :: nome):\n${categoriesList}\n\nTransações (id :: descrição):\n${itemsList}`,
        },
      ],
    });

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('');

    try {
      const jsonStart = text.indexOf('[');
      const jsonEnd = text.lastIndexOf(']');
      const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1)) as Array<{
        id: string;
        categoryId: string | null;
        confidence: number;
      }>;
      const validCategoryIds = new Set(categories.map((c) => c.id));
      const validItemIds = new Set(items.map((i) => i.id));
      return parsed
        .filter((p) => validItemIds.has(p.id))
        .map((p) => ({
          id: p.id,
          categoryId: p.categoryId && validCategoryIds.has(p.categoryId) ? p.categoryId : null,
          confidence: typeof p.confidence === 'number' ? Math.min(1, Math.max(0, p.confidence)) : 0,
        }));
    } catch {
      throw new Error('Resposta da IA em formato inesperado — tente novamente.');
    }
  },

  async chatStream(messages: ChatMessage[], systemContext: string): Promise<ReadableStream<Uint8Array>> {
    const anthropic = client();
    const stream = anthropic.messages.stream({
      model: CHAT_MODEL,
      max_tokens: 1500,
      system: systemContext,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    });

    const encoder = new TextEncoder();
    return new ReadableStream<Uint8Array>({
      start(controller) {
        stream.on('text', (text) => controller.enqueue(encoder.encode(text)));
        stream.on('end', () => controller.close());
        stream.on('error', (err) => controller.error(err));
      },
      cancel() {
        stream.abort();
      },
    });
  },
};
