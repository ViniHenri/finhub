import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { sumCents } from '@/core/money';
import { monthStart } from '@/core/dates';
import { listCategories } from '@/features/categories/queries';
import { BudgetList, type BudgetLine } from '@/features/budgets/components/budget-list';
import { PageHeader } from '@/features/shared/components/page-header';
import { monthRange, resolveMonth } from '@/features/shared/period';
import { requireSession } from '@/features/shared/session';

export const metadata: Metadata = { title: 'Orçamentos' };

export default async function BudgetsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await props.searchParams;
  const month = resolveMonth(sp.m);
  const { from, to } = monthRange(month);

  const session = await requireSession();
  const supabase = await createClient();

  const [categories, { data: budgets }, { data: spent }] = await Promise.all([
    listCategories(),
    supabase
      .from('budgets')
      .select('category_id, amount_cents')
      .eq('household_id', session.householdId)
      .eq('month', monthStart(month)),
    supabase
      .from('transactions')
      .select('category_id, amount_cents')
      .eq('household_id', session.householdId)
      .eq('type', 'expense')
      .gte('date', from)
      .lte('date', to)
      .limit(10000),
  ]);

  const budgetMap = new Map((budgets ?? []).map((b) => [b.category_id, b.amount_cents]));
  const spentMap = new Map<string, number[]>();
  for (const t of spent ?? []) {
    if (!t.category_id) continue;
    (spentMap.get(t.category_id) ?? spentMap.set(t.category_id, []).get(t.category_id)!).push(t.amount_cents);
  }

  const lines: BudgetLine[] = categories
    .filter((c) => c.kind === 'expense')
    .map((category) => ({
      category,
      amountCents: budgetMap.get(category.id) ?? null,
      spentCents: sumCents(spentMap.get(category.id) ?? []),
    }))
    .sort((a, b) => (b.amountCents !== null ? 1 : 0) - (a.amountCents !== null ? 1 : 0) || b.spentCents - a.spentCents);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Orçamentos"
        description="Limite de gasto por categoria — o mês é o do seletor no topo."
      />
      <BudgetList lines={lines} month={month} />
    </div>
  );
}
