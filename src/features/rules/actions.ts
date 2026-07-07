'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import { normalizeDescription } from '@/core/categorization';
import type { ActionResult } from '@/core/types';

export async function createRule(input: unknown): Promise<ActionResult> {
  const parsed = z
    .object({
      matcher: z.string().trim().min(2, 'Matcher muito curto'),
      categoryId: z.string().uuid('Escolha a categoria'),
    })
    .safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const matcher = normalizeDescription(parsed.data.matcher);
  if (!matcher) return failure('Matcher inválido após normalização.');

  const session = await requireSession();
  const supabase = await createClient();
  const { error } = await supabase.from('categorization_rules').upsert(
    {
      household_id: session.householdId,
      matcher,
      category_id: parsed.data.categoryId,
      source: 'user',
    },
    { onConflict: 'household_id,matcher' },
  );
  if (error) return failure(errorMessage(error));

  revalidatePath('/configuracoes/regras');
  return success(undefined);
}

export async function deleteRule(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from('categorization_rules').delete().eq('id', id);
  if (error) return failure(errorMessage(error));

  revalidatePath('/configuracoes/regras');
  return success(undefined);
}
