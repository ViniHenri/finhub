import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { addDays, lastMonths, monthRange, todayISO } from '@/core/dates';
import { upcomingOccurrences } from '@/core/recurrence';
import { sumCents } from '@/core/money';
import type { CashFlowPoint, Cents, ISODate } from '@/core/types';

export interface CategoryEvolutionSeries {
  id: string;
  name: string;
  color: string;
  points: Array<{ month: ISODate; totalCents: Cents }>;
}

export interface ResponsibleBreakdown {
  key: string; // userId ou 'shared'
  label: string;
  expenseCents: Cents;
  incomeCents: Cents;
}

export interface ProjectionPoint {
  date: ISODate;
  balanceCents: Cents;
}

export interface ReportData {
  cashFlow: CashFlowPoint[];
  categoryEvolution: CategoryEvolutionSeries[];
  responsibles: ResponsibleBreakdown[];
  projection: ProjectionPoint[];
}

export async function getReportData(month: ISODate): Promise<ReportData> {
  const session = await requireSession();
  const supabase = await createClient();
  const hid = session.householdId;

  const months12 = lastMonths(month, 12);
  const windowFrom = months12[0];
  const { from: monthFrom, to: monthTo } = monthRange(month);
  const windowTo = monthTo > todayISO() ? monthTo : todayISO();
  const today = todayISO();
  const horizon = addDays(today, 90);

  const [txWindow, balances, pendingTx, closedInvoices, rules] = await Promise.all([
    supabase
      .from('transactions')
      .select('type, status, amount_cents, date, category_id, responsible_user_id, categories(id, name, color)')
      .eq('household_id', hid)
      .gte('date', windowFrom)
      .lte('date', windowTo)
      .in('type', ['income', 'expense'])
      .limit(20000),
    supabase.from('account_balances').select('balance_cents').eq('household_id', hid),
    supabase
      .from('transactions')
      .select('type, amount_cents, due_date')
      .eq('household_id', hid)
      .eq('status', 'pending')
      .not('due_date', 'is', null)
      .lte('due_date', horizon),
    supabase
      .from('card_invoices')
      .select('id, due_date')
      .eq('household_id', hid)
      .eq('status', 'closed')
      .lte('due_date', horizon),
    supabase.from('recurring_rules').select('*').eq('household_id', hid).eq('active', true),
  ]);

  type TxRow = {
    type: 'income' | 'expense';
    status: string;
    amount_cents: number;
    date: string;
    category_id: string | null;
    responsible_user_id: string | null;
    categories: { id: string; name: string; color: string } | null;
  };
  const rows = (txWindow.data ?? []) as unknown as TxRow[];
  const cleared = rows.filter((r) => r.status === 'cleared');

  // 1) fluxo de caixa 12 meses
  const cashFlow: CashFlowPoint[] = months12.map((m) => {
    const { from, to } = monthRange(m);
    const inMonth = cleared.filter((r) => r.date >= from && r.date <= to);
    return {
      month: m,
      incomeCents: sumCents(inMonth.filter((r) => r.type === 'income').map((r) => r.amount_cents)),
      expenseCents: sumCents(inMonth.filter((r) => r.type === 'expense').map((r) => r.amount_cents)),
    };
  });

  // 2) evolução das 5 maiores categorias de despesa (janela de 6 meses)
  const months6 = lastMonths(month, 6);
  const window6 = cleared.filter((r) => r.type === 'expense' && r.date >= months6[0]);
  const catTotals = new Map<string, { name: string; color: string; total: number }>();
  for (const r of window6) {
    if (!r.categories) continue;
    const c = catTotals.get(r.categories.id) ?? { name: r.categories.name, color: r.categories.color, total: 0 };
    c.total += r.amount_cents;
    catTotals.set(r.categories.id, c);
  }
  const top5 = [...catTotals.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 5);
  const categoryEvolution: CategoryEvolutionSeries[] = top5.map(([id, meta]) => ({
    id,
    name: meta.name,
    color: meta.color,
    points: months6.map((m) => {
      const { from, to } = monthRange(m);
      return {
        month: m,
        totalCents: sumCents(
          window6.filter((r) => r.categories?.id === id && r.date >= from && r.date <= to).map((r) => r.amount_cents),
        ),
      };
    }),
  }));

  // 3) por responsável (mês selecionado)
  const monthRows = cleared.filter((r) => r.date >= monthFrom && r.date <= monthTo);
  const respKeys = ['shared', ...session.members.map((m) => m.userId)];
  const responsibles: ResponsibleBreakdown[] = respKeys
    .map((key) => {
      const match = (r: TxRow) =>
        key === 'shared' ? r.responsible_user_id === null : r.responsible_user_id === key;
      return {
        key,
        label: key === 'shared' ? 'Compartilhado' : session.members.find((m) => m.userId === key)?.fullName ?? '—',
        expenseCents: sumCents(monthRows.filter((r) => r.type === 'expense' && match(r)).map((r) => r.amount_cents)),
        incomeCents: sumCents(monthRows.filter((r) => r.type === 'income' && match(r)).map((r) => r.amount_cents)),
      };
    })
    .filter((r) => r.expenseCents > 0 || r.incomeCents > 0);

  // 4) projeção de saldo 90 dias: saldo atual + pendências + faturas fechadas + recorrências
  const currentBalance = sumCents((balances.data ?? []).map((b) => b.balance_cents));
  const events = new Map<string, number>(); // date → delta

  const push = (date: string, delta: number) => events.set(date, (events.get(date) ?? 0) + delta);

  for (const t of pendingTx.data ?? []) {
    const date = t.due_date! < today ? today : t.due_date!;
    push(date, t.type === 'income' ? t.amount_cents : -t.amount_cents);
  }
  if ((closedInvoices.data ?? []).length > 0) {
    const { data: totals } = await supabase
      .from('invoice_totals')
      .select('invoice_id, total_cents')
      .in('invoice_id', (closedInvoices.data ?? []).map((i) => i.id));
    const totalMap = new Map((totals ?? []).map((t) => [t.invoice_id, t.total_cents]));
    for (const inv of closedInvoices.data ?? []) {
      const date = inv.due_date < today ? today : inv.due_date;
      push(date, -(totalMap.get(inv.id) ?? 0));
    }
  }
  for (const rule of rules.data ?? []) {
    if (rule.card_id) continue; // recorrência de cartão afeta fatura, não caixa direto
    const occurrences = upcomingOccurrences(
      rule.next_occurrence,
      rule.frequency,
      rule.interval_count,
      24,
      rule.end_date,
    ).filter((d) => d <= horizon);
    for (const d of occurrences) {
      push(d < today ? today : d, rule.type === 'income' ? rule.amount_cents : -rule.amount_cents);
    }
  }

  const projection: ProjectionPoint[] = [];
  let running = currentBalance;
  for (let cursor = today, i = 0; cursor <= horizon && i <= 90; cursor = addDays(cursor, 1), i++) {
    running += events.get(cursor) ?? 0;
    if (i % 3 === 0 || cursor === horizon) {
      projection.push({ date: cursor, balanceCents: running });
    }
  }

  return { cashFlow, categoryEvolution, responsibles, projection };
}
