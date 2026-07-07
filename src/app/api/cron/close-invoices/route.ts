import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedCron, unauthorized } from '@/lib/cron-auth';

/** Fecha faturas cujo dia de fechamento passou. Idempotente. Rodar 1×/dia. */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return unauthorized();

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc('app_close_due_invoices');
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, closed: data });
}
