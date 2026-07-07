import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import type { Category } from '@/core/types';

export async function listCategories(options?: { includeArchived?: boolean }): Promise<Category[]> {
  const session = await requireSession();
  const supabase = await createClient();

  const { data } = await supabase
    .from('categories')
    .select('*')
    .eq('household_id', session.householdId)
    .order('name');

  return (data ?? [])
    .filter((c) => options?.includeArchived || !c.archived_at)
    .map((c) => ({
      id: c.id,
      kind: c.kind,
      name: c.name,
      parentId: c.parent_id,
      color: c.color,
      icon: c.icon,
      isSystem: c.is_system,
      archived: c.archived_at !== null,
    }));
}
