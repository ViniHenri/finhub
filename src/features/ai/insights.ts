import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { addMonths, monthRange, monthStart, todayISO } from '@/core/dates';
import { formatBRL, sumCents } from '@/core/money';

export interface ComputedInsight {
  kind: 'anomaly' | 'summary' | 'saving_tip';
  title: string;
  body: string;
}

/**
 * Insights determinísticos (custo zero): anomalias por categoria vs média dos
 * 3 meses anteriores e resumo do ritmo do mês. A IA entra só no chat — dado
 * computável não precisa de LLM.
 */
export async function computeInsights(): Promise<ComputedInsight[]> {
  const session = await requireSession();
  const supabase = await createClient();
  const today = todayISO();
  const currentMonth = monthStart(today);
  const windowFrom = addMonths(currentMonth, -3);
  const { to: currentTo } = monthRange(currentMonth);

  const { data } = await supabase
    .from('transactions')
    .select('type, status, amount_cents, date, categories(id, name)')
    .eq('household_id', session.householdId)
    .eq('type', 'expense')
    .eq('status', 'cleared')
    .gte('date', windowFrom)
    .lte('date', currentTo)
    .limit(20000);

  type Row = { amount_cents: number; date: string; categories: { id: string; name: string } | null };
  const rows = (data ?? []) as unknown as Row[];
  const insights: ComputedInsight[] = [];

  // anomalias por categoria: mês atual vs média dos 3 anteriores
  const byCategory = new Map<string, { name: string; current: number; previous: number[] }>();
  for (const r of rows) {
    if (!r.categories) continue;
    const entry = byCategory.get(r.categories.id) ?? { name: r.categories.name, current: 0, previous: [] };
    if (r.date >= currentMonth) {
      entry.current += r.amount_cents;
    } else {
      entry.previous.push(r.amount_cents);
    }
    byCategory.set(r.categories.id, entry);
  }

  for (const entry of byCategory.values()) {
    const avgPrevious = sumCents(entry.previous) / 3;
    if (avgPrevious < 5000) continue; // categorias irrelevantes (< R$ 50/mês) não geram alerta
    if (entry.current > avgPrevious * 1.5) {
      const pct = Math.round((entry.current / avgPrevious - 1) * 100);
      insights.push({
        kind: 'anomaly',
        title: `${entry.name} ${pct}% acima do normal`,
        body: `Você já gastou ${formatBRL(entry.current)} com ${entry.name} este mês — a média dos últimos 3 meses é ${formatBRL(Math.round(avgPrevious))}.`,
      });
    }
  }

  // ritmo do mês
  const currentRows = rows.filter((r) => r.date >= currentMonth);
  const spent = sumCents(currentRows.map((r) => r.amount_cents));
  const dayOfMonth = Number(today.slice(8, 10));
  const { to } = monthRange(currentMonth);
  const daysInMonth = Number(to.slice(8, 10));
  if (spent > 0 && dayOfMonth >= 5) {
    const projected = Math.round((spent / dayOfMonth) * daysInMonth);
    insights.push({
      kind: 'summary',
      title: 'Ritmo do mês',
      body: `Gasto até agora: ${formatBRL(spent)} em ${dayOfMonth} dias. Nesse ritmo, o mês fecha em ~${formatBRL(projected)}.`,
    });
  }

  return insights.slice(0, 6);
}
