import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { addMonths, lastMonths, monthRange, monthStart, todayISO } from '@/core/dates';
import { sumCents } from '@/core/money';
import type { CashFlowPoint, Cents, ISODate } from '@/core/types';

export interface CategorySlice {
  id: string;
  name: string;
  color: string;
  totalCents: Cents;
}

export interface UpcomingDue {
  id: string;
  kind: 'transaction' | 'invoice';
  description: string;
  amountCents: Cents;
  dueDate: ISODate;
  overdue: boolean;
}

export interface BudgetProgress {
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  amountCents: Cents;
  spentCents: Cents;
}

export interface GoalProgress {
  id: string;
  name: string;
  color: string | null;
  targetCents: Cents;
  currentCents: Cents;
}

export interface DashboardData {
  monthIncomeCents: Cents;
  monthExpenseCents: Cents;
  prevIncomeCents: Cents;
  prevExpenseCents: Cents;
  cashFlow: CashFlowPoint[];
  categories: CategorySlice[];
  upcoming: UpcomingDue[];
  budgets: BudgetProgress[];
  goals: GoalProgress[];
}

export async function getDashboardData(month: ISODate): Promise<DashboardData> {
  const session = await requireSession();
  const supabase = await createClient();
  const hid = session.householdId;

  const months = lastMonths(month, 6);
  const windowFrom = months[0];
  const { to: windowTo } = monthRange(month);
  const { from: monthFrom, to: monthTo } = monthRange(month);
  const { from: prevFrom, to: prevTo } = monthRange(addMonths(month, -1));
  const today = todayISO();

  const [txWindow, upcomingTx, invoicesDue, budgetRows, goalRows, contributions] = await Promise.all([
    supabase
      .from('transactions')
      .select('type, status, amount_cents, date, category_id, categories(id, name, color)')
      .eq('household_id', hid)
      .gte('date', windowFrom)
      .lte('date', windowTo)
      .in('type', ['income', 'expense'])
      .limit(10000),
    supabase
      .from('transactions')
      .select('id, description, amount_cents, due_date')
      .eq('household_id', hid)
      .eq('status', 'pending')
      .not('due_date', 'is', null)
      .lte('due_date', addMonths(today, 1))
      .order('due_date')
      .limit(12),
    supabase
      .from('card_invoices')
      .select('id, due_date, status, credit_cards(name)')
      .eq('household_id', hid)
      .eq('status', 'closed')
      .order('due_date')
      .limit(6),
    supabase
      .from('budgets')
      .select('category_id, amount_cents, categories(id, name, color)')
      .eq('household_id', hid)
      .eq('month', monthStart(month)),
    supabase
      .from('goals')
      .select('id, name, color, target_amount_cents')
      .eq('household_id', hid)
      .is('archived_at', null)
      .order('created_at')
      .limit(6),
    supabase.from('goal_contributions').select('goal_id, amount_cents').eq('household_id', hid),
  ]);

  type TxRow = {
    type: 'income' | 'expense';
    status: 'pending' | 'cleared';
    amount_cents: number;
    date: string;
    category_id: string | null;
    categories: { id: string; name: string; color: string } | null;
  };
  const rows = (txWindow.data ?? []) as unknown as TxRow[];

  // fluxo de caixa 6 meses (só efetivadas)
  const cashFlow: CashFlowPoint[] = months.map((m) => {
    const { from, to } = monthRange(m);
    const inMonth = rows.filter((r) => r.date >= from && r.date <= to && r.status === 'cleared');
    return {
      month: m,
      incomeCents: sumCents(inMonth.filter((r) => r.type === 'income').map((r) => r.amount_cents)),
      expenseCents: sumCents(inMonth.filter((r) => r.type === 'expense').map((r) => r.amount_cents)),
    };
  });

  const inMonth = (from: string, to: string) => rows.filter((r) => r.date >= from && r.date <= to);
  const monthRows = inMonth(monthFrom, monthTo);
  const prevRows = inMonth(prevFrom, prevTo);

  // gastos por categoria no mês
  const byCategory = new Map<string, CategorySlice>();
  for (const r of monthRows) {
    if (r.type !== 'expense') continue;
    const key = r.categories?.id ?? 'none';
    const current = byCategory.get(key) ?? {
      id: key,
      name: r.categories?.name ?? 'Sem categoria',
      color: r.categories?.color ?? '#8b8b8b',
      totalCents: 0,
    };
    current.totalCents += r.amount_cents;
    byCategory.set(key, current);
  }
  const categories = [...byCategory.values()].sort((a, b) => b.totalCents - a.totalCents);

  // a vencer: transações pendentes + faturas fechadas
  type InvoiceRow = {
    id: string;
    due_date: string;
    credit_cards: { name: string } | null;
  };
  const invoiceRows = (invoicesDue.data ?? []) as unknown as InvoiceRow[];
  let invoiceTotalMap = new Map<string, number>();
  if (invoiceRows.length > 0) {
    const { data: totals } = await supabase
      .from('invoice_totals')
      .select('invoice_id, total_cents')
      .in('invoice_id', invoiceRows.map((i) => i.id));
    invoiceTotalMap = new Map((totals ?? []).map((t) => [t.invoice_id, t.total_cents]));
  }
  const upcoming: UpcomingDue[] = [
    ...(upcomingTx.data ?? []).map((t) => ({
      id: t.id,
      kind: 'transaction' as const,
      description: t.description,
      amountCents: t.amount_cents,
      dueDate: t.due_date!,
      overdue: t.due_date! < today,
    })),
    ...invoiceRows.map((i) => ({
      id: i.id,
      kind: 'invoice' as const,
      description: `Fatura ${i.credit_cards?.name ?? 'cartão'}`,
      amountCents: invoiceTotalMap.get(i.id) ?? 0,
      dueDate: i.due_date,
      overdue: i.due_date < today,
    })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // orçamentos do mês com consumo
  type BudgetRow = {
    category_id: string;
    amount_cents: number;
    categories: { id: string; name: string; color: string } | null;
  };
  const budgets: BudgetProgress[] = ((budgetRows.data ?? []) as unknown as BudgetRow[])
    .map((b) => ({
      categoryId: b.category_id,
      categoryName: b.categories?.name ?? '—',
      categoryColor: b.categories?.color ?? '#8b8b8b',
      amountCents: b.amount_cents,
      spentCents: sumCents(
        monthRows
          .filter((r) => r.type === 'expense' && r.category_id === b.category_id)
          .map((r) => r.amount_cents),
      ),
    }))
    .sort((a, b) => b.spentCents / b.amountCents - a.spentCents / a.amountCents);

  const contributionSum = new Map<string, number>();
  for (const c of contributions.data ?? []) {
    contributionSum.set(c.goal_id, (contributionSum.get(c.goal_id) ?? 0) + c.amount_cents);
  }
  const goals: GoalProgress[] = (goalRows.data ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    color: g.color,
    targetCents: g.target_amount_cents,
    currentCents: contributionSum.get(g.id) ?? 0,
  }));

  const clearedOnly = (list: TxRow[]) => list.filter((r) => r.status === 'cleared');

  return {
    monthIncomeCents: sumCents(clearedOnly(monthRows).filter((r) => r.type === 'income').map((r) => r.amount_cents)),
    monthExpenseCents: sumCents(clearedOnly(monthRows).filter((r) => r.type === 'expense').map((r) => r.amount_cents)),
    prevIncomeCents: sumCents(clearedOnly(prevRows).filter((r) => r.type === 'income').map((r) => r.amount_cents)),
    prevExpenseCents: sumCents(clearedOnly(prevRows).filter((r) => r.type === 'expense').map((r) => r.amount_cents)),
    cashFlow,
    categories,
    upcoming,
    budgets,
    goals,
  };
}
