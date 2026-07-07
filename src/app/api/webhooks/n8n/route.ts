import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedCron, unauthorized } from '@/lib/cron-auth';
import { normalizeDescription } from '@/core/categorization';

const bodySchema = z.object({
  householdId: z.string().uuid(),
  action: z.literal('mark_paid'),
  // texto livre vindo do WhatsApp: "paguei conta de luz" → query "conta de luz"
  query: z.string().min(2).max(140),
});

/**
 * Entrada de automações do n8n (ex.: resposta "paguei X" no WhatsApp).
 * Procura a transação pendente mais próxima do texto e marca como paga.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return unauthorized();

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: 'Payload inválido' }, { status: 400 });
  const { householdId, query } = parsed.data;

  const supabase = createAdminClient();
  const { data: pending } = await supabase
    .from('transactions')
    .select('id, description, amount_cents, due_date')
    .eq('household_id', householdId)
    .eq('status', 'pending')
    .order('due_date', { ascending: true, nullsFirst: false })
    .limit(100);

  const normalizedQuery = normalizeDescription(query);
  const match = (pending ?? []).find((t) => {
    const desc = normalizeDescription(t.description);
    return desc.includes(normalizedQuery) || normalizedQuery.includes(desc);
  });

  if (!match) {
    return Response.json({ ok: false, error: 'Nenhuma conta pendente parecida encontrada' }, { status: 404 });
  }

  const { error } = await supabase.from('transactions').update({ status: 'cleared' }).eq('id', match.id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  return Response.json({
    ok: true,
    paid: { id: match.id, description: match.description, amountCents: match.amount_cents },
  });
}
