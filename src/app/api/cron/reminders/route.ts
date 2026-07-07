import { createAdminClient } from '@/lib/supabase/admin';
import { isAuthorizedCron, unauthorized } from '@/lib/cron-auth';

/**
 * Vencimentos dos próximos N dias (default 3) para o n8n montar os lembretes
 * (WhatsApp via Evolution API). Não envia nada — só entrega os dados.
 */
export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) return unauthorized();

  const { searchParams } = new URL(request.url);
  const days = Math.min(30, Math.max(0, Number(searchParams.get('days') ?? 3)));

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc('app_upcoming_dues', { p_days: days });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, dues: data });
}
