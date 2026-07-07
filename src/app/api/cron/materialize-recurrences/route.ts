import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedCron, unauthorized } from '@/lib/cron-auth';

/** Materializa lançamentos das recorrências vencidas. Idempotente. Rodar 1×/dia. */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return unauthorized();

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc('app_materialize_recurrences');
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, created: data });
}
