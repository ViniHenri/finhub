import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { listCategories } from '@/features/categories/queries';
import { RulesManager, type RuleRow } from '@/features/rules/components/rules-manager';
import { requireSession } from '@/features/shared/session';

export const metadata: Metadata = { title: 'Regras' };

export default async function RulesSettingsPage() {
  const session = await requireSession();
  const supabase = await createClient();

  const [{ data: rules }, categories] = await Promise.all([
    supabase
      .from('categorization_rules')
      .select('id, matcher, category_id, source, priority, hits')
      .eq('household_id', session.householdId)
      .order('priority')
      .order('matcher'),
    listCategories({ includeArchived: true }),
  ]);

  const rows: RuleRow[] = (rules ?? []).map((r) => ({
    id: r.id,
    matcher: r.matcher,
    categoryId: r.category_id,
    source: r.source,
    priority: r.priority,
    hits: r.hits,
  }));

  return <RulesManager rules={rows} categories={categories} />;
}
