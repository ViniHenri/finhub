import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import type { Goal } from '@/core/types';
import { GoalsGrid } from '@/features/goals/components/goals-grid';
import { PageHeader } from '@/features/shared/components/page-header';
import { requireSession } from '@/features/shared/session';

export const metadata: Metadata = { title: 'Metas' };

export default async function GoalsPage() {
  const session = await requireSession();
  const supabase = await createClient();

  const [{ data: goalRows }, { data: contributions }] = await Promise.all([
    supabase
      .from('goals')
      .select('*')
      .eq('household_id', session.householdId)
      .is('archived_at', null)
      .order('created_at'),
    supabase
      .from('goal_contributions')
      .select('goal_id, amount_cents')
      .eq('household_id', session.householdId),
  ]);

  const sums = new Map<string, number>();
  for (const c of contributions ?? []) {
    sums.set(c.goal_id, (sums.get(c.goal_id) ?? 0) + c.amount_cents);
  }

  const goals: Goal[] = (goalRows ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    icon: g.icon,
    color: g.color,
    targetAmountCents: g.target_amount_cents,
    currentAmountCents: sums.get(g.id) ?? 0,
    targetDate: g.target_date,
    archived: false,
  }));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Metas" description="Objetivos de economia com progresso e ritmo sugerido." />
      <GoalsGrid goals={goals} />
    </div>
  );
}
