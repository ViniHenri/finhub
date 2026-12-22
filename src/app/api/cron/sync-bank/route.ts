import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedCron, unauthorized } from '@/lib/cron-auth';
import { isPluggyConfigured } from '@/lib/pluggy';
import { syncPluggyLinks } from '@/features/bank-sync/service';

/**
 * Sincroniza contas e cartões vinculados ao Open Finance (Pluggy).
 * Idempotente: lançamentos já gravados são reconhecidos pelo id do banco e
 * compras já registradas pelo Atalho do iPhone são "adotadas", não duplicadas.
 * Rodar 1×/dia (o Meu Pluggy atualiza a cada 24 h).
 */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return unauthorized();
  if (!isPluggyConfigured()) {
    return Response.json({ ok: false, error: 'PLUGGY_CLIENT_ID/PLUGGY_CLIENT_SECRET não configurados' }, { status: 503 });
  }

  try {
    const results = await syncPluggyLinks(createAdminClient());
    const failed = results.filter((r) => r.error);
    return Response.json({ ok: failed.length === 0, results }, { status: failed.length && failed.length === results.length ? 502 : 200 });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
