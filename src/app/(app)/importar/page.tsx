import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { formatDateBR } from '@/core/dates';
import { listAccounts } from '@/features/accounts/queries';
import { listCards } from '@/features/cards/queries';
import { ImportUploader } from '@/features/imports/components/import-uploader';
import { RemoveBatchButton } from '@/features/imports/components/remove-batch-button';
import { PageHeader } from '@/features/shared/components/page-header';
import { requireSession } from '@/features/shared/session';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Importar' };

const STATUS_LABEL = { reviewing: 'em revisão', confirmed: 'importado', discarded: 'descartado' } as const;

export default async function ImportPage() {
  const session = await requireSession();
  const supabase = await createClient();
  const [accounts, cards, { data: batches }] = await Promise.all([
    listAccounts(),
    listCards(),
    supabase
      .from('import_batches')
      .select('id, file_name, format, status, rows_total, rows_imported, created_at')
      .eq('household_id', session.householdId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Importar extrato"
        description="CSV ou OFX exportado do banco. Você revisa tudo antes de confirmar."
      />
      <ImportUploader accounts={accounts} cards={cards} />

      {(batches ?? []).length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-sm font-medium text-muted-foreground">Histórico</h2>
          <ul className="divide-y rounded-lg border bg-card">
            {(batches ?? []).map((batch) => (
              <li key={batch.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  {batch.status === 'reviewing' ? (
                    <Link href={`/importar/${batch.id}`} className="truncate font-medium hover:underline">
                      {batch.file_name}
                    </Link>
                  ) : (
                    <p className="truncate">{batch.file_name}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {formatDateBR(batch.created_at.slice(0, 10))} · {batch.rows_total} linha(s)
                    {batch.status === 'confirmed' && ` · ${batch.rows_imported} importada(s)`}
                  </p>
                </div>
                <Badge
                  variant={batch.status === 'confirmed' ? 'default' : batch.status === 'reviewing' ? 'outline' : 'secondary'}
                  className="text-[10px]"
                >
                  {STATUS_LABEL[batch.status]}
                </Badge>
                <RemoveBatchButton
                  batchId={batch.id}
                  fileName={batch.file_name}
                  imported={batch.status === 'confirmed' ? batch.rows_imported : 0}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
