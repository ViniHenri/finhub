import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { buildFinancialContext } from '@/features/ai/context';
import { claudeProvider } from '@/lib/ai/claude';

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(4000) }))
    .min(1)
    .max(30),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response('Não autenticado', { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response('Payload inválido', { status: 400 });

  try {
    const context = await buildFinancialContext();
    const stream = await claudeProvider.chatStream(parsed.data.messages, context);
    return new Response(stream, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Accel-Buffering': 'no' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro no assistente';
    return new Response(message, { status: 500 });
  }
}
