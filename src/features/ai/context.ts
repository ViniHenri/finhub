import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { monthRange, monthStart, todayISO } from '@/core/dates';
import { formatBRL, sumCents } from '@/core/money';

/**
 * Contexto financeiro do household para o chat: agregados do mês, saldos e
 * pendências — nunca dados de outro household (as queries herdam a sessão/RLS).
 */
export async function buildFinancialContext(): Promise<string> {
  const session = await requireSession();
  const supabase = await createClient();
  const today = todayISO();
  const { from, to } = monthRange(monthStart(today));

  const [{ data: balances }, { data: monthTx }, { data: pending }] = await Promise.all([
    supabase.from('account_balances').select('balance_cents').eq('household_id', session.householdId),
    supabase
      .from('transactions')
      .select('type, status, amount_cents, description, date, categories(name)')
      .eq('household_id', session.householdId)
      .gte('date', from)
      .lte('date', to)
      .in('type', ['income', 'expense'])
      .limit(2000),
    supabase
      .from('transactions')
      .select('description, amount_cents, due_date')
      .eq('household_id', session.householdId)
      .eq('status', 'pending')
      .order('due_date')
      .limit(15),
  ]);

  const cleared = (monthTx ?? []).filter((t) => t.status === 'cleared');
  const income = sumCents(cleared.filter((t) => t.type === 'income').map((t) => t.amount_cents));
  const expense = sumCents(cleared.filter((t) => t.type === 'expense').map((t) => t.amount_cents));

  const byCategory = new Map<string, number>();
  for (const t of cleared) {
    if (t.type !== 'expense') continue;
    const name = (t.categories as unknown as { name: string } | null)?.name ?? 'Sem categoria';
    byCategory.set(name, (byCategory.get(name) ?? 0) + t.amount_cents);
  }
  const topCategories = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, cents]) => `${name}: ${formatBRL(cents)}`)
    .join('; ');

  const pendingList = (pending ?? [])
    .map((p) => `${p.description} (${formatBRL(p.amount_cents)}, vence ${p.due_date ?? 'sem data'})`)
    .join('; ');

  return [
    `Você é o assistente financeiro do FinHub para a família "${session.householdName}".`,
    `Hoje é ${today}. Responda em português brasileiro, direto e útil. Valores em R$.`,
    `Use APENAS os dados abaixo; se não souber, diga que não tem o dado e sugira onde ver no app.`,
    ``,
    `DADOS DO MÊS ATUAL (${from} a ${to}):`,
    `- Saldo consolidado das contas: ${formatBRL(sumCents((balances ?? []).map((b) => b.balance_cents)))}`,
    `- Receitas efetivadas: ${formatBRL(income)} | Despesas efetivadas: ${formatBRL(expense)} | Resultado: ${formatBRL(income - expense)}`,
    `- Gastos por categoria: ${topCategories || 'nenhum'}`,
    `- Contas pendentes: ${pendingList || 'nenhuma'}`,
  ].join('\n');
}
