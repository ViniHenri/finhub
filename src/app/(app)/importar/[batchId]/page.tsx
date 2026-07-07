import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { ImportRow } from '@/core/types';
import { listCategories } from '@/features/categories/queries';
import { ImportReview } from '@/features/imports/components/import-review';
import { PageHeader } from '@/features/shared/components/page-header';

export const metadata: Metadata = { title: 'Revisar importação' };

export default async function ImportReviewPage(props: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await props.params;
  const supabase = await createClient();

  const [{ data: batch }, categories] = await Promise.all([
    supabase
      .from('import_batches')
      .select('id, file_name, status, rows')
      .eq('id', batchId)
      .single(),
    listCategories(),
  ]);

  if (!batch) notFound();
  if (batch.status !== 'reviewing') redirect('/importar');

  const rows = (batch.rows ?? []) as unknown as ImportRow[];

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Revisar importação"
        description={`${batch.file_name} — desmarque o que não deve entrar e ajuste categorias.`}
      />
      <ImportReview batchId={batch.id} initialRows={rows} categories={categories} />
    </div>
  );
}
