'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { errorMessage, failure, success, zodFailure } from '@/features/shared/action-utils';
import { matchRule } from '@/core/categorization';
import { importHash } from '@/core/import-hash';
import { parseCsvStatement } from '@/core/parsers/csv';
import { parseOfxStatement } from '@/core/parsers/ofx';
import type { ActionResult, ImportRow } from '@/core/types';

const MAX_CONTENT = 2 * 1024 * 1024; // 2 MB de texto é muito extrato

const createBatchSchema = z
  .object({
    fileName: z.string().min(1),
    format: z.enum(['csv', 'ofx']),
    content: z.string().min(1, 'Arquivo vazio').max(MAX_CONTENT, 'Arquivo grande demais'),
    accountId: z.string().uuid().nullable(),
    cardId: z.string().uuid().nullable(),
  })
  .refine((d) => (d.accountId === null) !== (d.cardId === null), {
    message: 'Escolha uma conta OU um cartão de destino',
    path: ['accountId'],
  });

export async function createImportBatch(input: unknown): Promise<ActionResult<{ batchId: string }>> {
  const parsed = createBatchSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);
  const d = parsed.data;

  const session = await requireSession();
  const supabase = await createClient();

  const { rows: parsedRows, errors } = d.format === 'csv'
    ? parseCsvStatement(d.content)
    : parseOfxStatement(d.content);

  if (parsedRows.length === 0) {
    return failure(
      `Nenhuma transação reconhecida no arquivo. ${errors[0] ? `Detalhe: ${errors[0].message}` : ''}`,
    );
  }

  const sourceId = d.accountId ?? d.cardId!;
  const withHash = parsedRows.map((r) => ({
    ...r,
    importHash: importHash(r.date, r.amountCents, r.description, sourceId),
  }));

  // marca duplicatas já existentes no banco
  const { data: existing } = await supabase
    .from('transactions')
    .select('import_hash')
    .eq('household_id', session.householdId)
    .in('import_hash', withHash.map((r) => r.importHash));
  const existingHashes = new Set((existing ?? []).map((e) => e.import_hash));

  // sugere categoria pelas regras
  const { data: ruleRows } = await supabase
    .from('categorization_rules')
    .select('id, matcher, category_id, priority')
    .eq('household_id', session.householdId)
    .order('priority');
  const rules = (ruleRows ?? []).map((r) => ({
    id: r.id,
    matcher: r.matcher,
    categoryId: r.category_id,
    priority: r.priority,
  }));

  const seenInFile = new Set<string>();
  const rows: ImportRow[] = withHash.map((r) => {
    const duplicate = existingHashes.has(r.importHash) || seenInFile.has(r.importHash);
    seenInFile.add(r.importHash);
    return {
      date: r.date,
      description: r.description,
      amountCents: r.amountCents,
      type: r.type,
      categoryId: matchRule(r.description, rules)?.categoryId ?? null,
      importHash: r.importHash,
      duplicate,
      selected: !duplicate,
    };
  });

  const { data: batch, error } = await supabase
    .from('import_batches')
    .insert({
      household_id: session.householdId,
      account_id: d.accountId,
      card_id: d.cardId,
      file_name: d.fileName,
      format: d.format,
      rows: rows as unknown as never,
      rows_total: rows.length,
      created_by: session.userId,
    })
    .select('id')
    .single();
  if (error) return failure(errorMessage(error));

  revalidatePath('/importar');
  return success({ batchId: batch.id });
}

const confirmSchema = z.object({
  batchId: z.string().uuid(),
  rows: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        description: z.string().min(1),
        amountCents: z.number().int().positive(),
        type: z.enum(['income', 'expense']),
        categoryId: z.string().uuid().nullable(),
        importHash: z.string().min(1),
      }),
    )
    .min(1, 'Nenhuma linha selecionada'),
});

export async function confirmImportBatch(input: unknown): Promise<ActionResult<{ imported: number }>> {
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return zodFailure(parsed.error);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('import_transactions', {
    p_batch_id: parsed.data.batchId,
    p_rows: parsed.data.rows.map((r) => ({
      date: r.date,
      description: r.description,
      amount_cents: r.amountCents,
      type: r.type,
      category_id: r.categoryId,
      import_hash: r.importHash,
    })) as unknown as never,
  });
  if (error) return failure(errorMessage(error));

  revalidatePath('/importar');
  revalidatePath('/transacoes');
  revalidatePath('/dashboard');
  return success({ imported: data ?? 0 });
}

export async function discardImportBatch(batchId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('import_batches')
    .update({ status: 'discarded', rows: [] })
    .eq('id', batchId);
  if (error) return failure(errorMessage(error));

  revalidatePath('/importar');
  return success(undefined);
}
