'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import { deriveMatcher, matchRule } from '@/core/categorization';
import { monthRange } from '@/core/dates';
import type { ActionResult } from '@/core/types';
import { claudeProvider } from '@/lib/ai/claude';

export interface AiSuggestion {
  transactionId: string;
  description: string;
  amountCents: number;
  categoryId: string;
  categoryName: string;
  confidence: number;
  source: 'rule' | 'ai';
}

/**
 * Sugere categorias para lançamentos sem categoria do mês:
 * 1ª camada: regras locais (custo zero); 2ª: UMA chamada de IA para o resto.
 */
export async function suggestCategories(month: string): Promise<ActionResult<{ suggestions: AiSuggestion[] }>> {
  const session = await requireSession();
  const supabase = await createClient();
  const { from, to } = monthRange(month);

  const [{ data: uncategorized }, { data: categoryRows }, { data: ruleRows }] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, description, amount_cents, type')
      .eq('household_id', session.householdId)
      .is('category_id', null)
      .in('type', ['income', 'expense'])
      .gte('date', from)
      .lte('date', to)
      .limit(100),
    supabase
      .from('categories')
      .select('id, name, kind')
      .eq('household_id', session.householdId)
      .is('archived_at', null),
    supabase
      .from('categorization_rules')
      .select('id, matcher, category_id, priority')
      .eq('household_id', session.householdId)
      .order('priority'),
  ]);

  const items = uncategorized ?? [];
  if (items.length === 0) return success({ suggestions: [] });

  const categories = categoryRows ?? [];
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const rules = (ruleRows ?? []).map((r) => ({
    id: r.id,
    matcher: r.matcher,
    categoryId: r.category_id,
    priority: r.priority,
  }));

  const suggestions: AiSuggestion[] = [];
  const forAi: typeof items = [];

  for (const item of items) {
    const matched = matchRule(item.description, rules);
    if (matched) {
      suggestions.push({
        transactionId: item.id,
        description: item.description,
        amountCents: item.amount_cents,
        categoryId: matched.categoryId,
        categoryName: categoryName.get(matched.categoryId) ?? '—',
        confidence: 1,
        source: 'rule',
      });
    } else {
      forAi.push(item);
    }
  }

  if (forAi.length > 0) {
    try {
      const results = await claudeProvider.categorize(
        forAi.map((i) => ({ id: i.id, description: i.description })),
        categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
      );
      for (const r of results) {
        if (!r.categoryId || r.confidence < 0.5) continue;
        const item = forAi.find((i) => i.id === r.id)!;
        suggestions.push({
          transactionId: r.id,
          description: item.description,
          amountCents: item.amount_cents,
          categoryId: r.categoryId,
          categoryName: categoryName.get(r.categoryId) ?? '—',
          confidence: r.confidence,
          source: 'ai',
        });
      }
    } catch (err) {
      // regras locais ainda valem mesmo se a IA falhar
      if (suggestions.length === 0) return failure(errorMessage(err));
    }
  }

  return success({ suggestions });
}

const applySchema = z.object({
  items: z
    .array(
      z.object({
        transactionId: z.string().uuid(),
        categoryId: z.string().uuid(),
        source: z.enum(['rule', 'ai']),
        description: z.string(),
      }),
    )
    .min(1),
});

/** Aplica sugestões aceitas e aprende regras para as vindas da IA. */
export async function applySuggestions(input: unknown): Promise<ActionResult<{ applied: number }>> {
  const parsed = applySchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const session = await requireSession();
  const supabase = await createClient();
  let applied = 0;

  for (const item of parsed.data.items) {
    const { error } = await supabase
      .from('transactions')
      .update({ category_id: item.categoryId })
      .eq('id', item.transactionId);
    if (error) return failure(errorMessage(error));
    applied++;

    if (item.source === 'ai') {
      const matcher = deriveMatcher(item.description);
      if (matcher) {
        await supabase.from('categorization_rules').upsert(
          {
            household_id: session.householdId,
            matcher,
            category_id: item.categoryId,
            source: 'ai',
          },
          { onConflict: 'household_id,matcher', ignoreDuplicates: true },
        );
      }
    }
  }

  revalidatePath('/transacoes');
  revalidatePath('/dashboard');
  revalidatePath('/configuracoes/regras');
  return success({ applied });
}
