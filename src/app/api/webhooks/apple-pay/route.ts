import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedShortcut, unauthorized } from '@/lib/cron-auth';
import { formatBRL } from '@/core/money';
import { ingestShortcutPurchase } from '@/features/bank-sync/service';

// Payload enviado pelo Atalho do iPhone (automação "Transação" da Carteira).
// O Atalho manda os campos como texto; "amount" aceita "R$ 12,34", "12,34" ou 12.34.
const bodySchema = z.object({
  card: z.string().trim().min(1).max(120),
  merchant: z.string().trim().max(200).default(''),
  amount: z.union([z.string().trim().min(1).max(40), z.number()]),
  householdId: z.string().uuid().optional(),
});

/** Registra na hora uma compra feita com Apple Pay. Não duplica compras já registradas. */
export async function POST(request: Request) {
  if (!isAuthorizedShortcut(request)) return unauthorized();

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ ok: false, message: 'Payload inválido', issues: parsed.error.issues }, { status: 400 });
  }

  const result = await ingestShortcutPurchase(createAdminClient(), parsed.data);
  switch (result.status) {
    case 'created':
      return Response.json(
        { ok: true, status: 'created', id: result.id, message: `${result.description} · ${formatBRL(result.amountCents)} registrado no FinHub` },
        { status: 201 },
      );
    case 'duplicate':
    case 'already_synced':
      return Response.json({ ok: true, status: result.status, id: result.id, message: 'Compra já registrada — nada duplicado' });
    case 'error':
      return Response.json({ ok: false, message: result.error }, { status: result.httpStatus });
  }
}
