'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { formatDateBR } from '@/core/dates';
import { formatBRL, sumCents } from '@/core/money';
import type { Category, ImportRow } from '@/core/types';
import { confirmImportBatch, discardImportBatch } from '../actions';

export function ImportReview({
  batchId,
  initialRows,
  categories,
}: {
  batchId: string;
  initialRows: ImportRow[];
  categories: Category[];
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [pending, startTransition] = useTransition();

  const selected = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const totalSelected = sumCents(selected.map((r) => (r.type === 'income' ? r.amountCents : -r.amountCents)));

  function update(index: number, patch: Partial<ImportRow>) {
    setRows((current) => current.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function confirm() {
    startTransition(async () => {
      const result = await confirmImportBatch({
        batchId,
        rows: selected.map((r) => ({
          date: r.date,
          description: r.description,
          amountCents: r.amountCents,
          type: r.type,
          categoryId: r.categoryId,
          importHash: r.importHash,
        })),
      });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`${result.data.imported} lançamento(s) importado(s).`);
        router.push('/transacoes');
      }
    });
  }

  function discard() {
    startTransition(async () => {
      const result = await discardImportBatch(batchId);
      if (!result.ok) toast.error(result.error);
      else router.push('/importar');
    });
  }

  const categoriesFor = (type: 'income' | 'expense') => categories.filter((c) => c.kind === type && !c.archived);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {selected.length} de {rows.length} linhas selecionadas · impacto:{' '}
          <span className={`font-medium tabular-nums ${totalSelected < 0 ? 'text-expense' : 'text-income'}`}>
            {formatBRL(totalSelected)}
          </span>
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={discard} disabled={pending}>
            Descartar
          </Button>
          <Button size="sm" onClick={confirm} disabled={pending || selected.length === 0}>
            {pending ? 'Importando…' : `Importar ${selected.length} lançamento(s)`}
          </Button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="w-10 px-3 py-2">
                <Checkbox
                  checked={selected.length === rows.length}
                  onCheckedChange={(v) => setRows((c) => c.map((r) => ({ ...r, selected: v === true })))}
                  aria-label="Selecionar tudo"
                />
              </th>
              <th className="px-2 py-2 font-medium">Data</th>
              <th className="px-2 py-2 font-medium">Descrição</th>
              <th className="px-2 py-2 font-medium">Categoria</th>
              <th className="px-2 py-2 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.importHash + i} className={`border-b last:border-0 ${!row.selected ? 'opacity-50' : ''}`}>
                <td className="px-3 py-1.5">
                  <Checkbox
                    checked={row.selected}
                    onCheckedChange={(v) => update(i, { selected: v === true })}
                    aria-label="Incluir linha"
                  />
                </td>
                <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{formatDateBR(row.date)}</td>
                <td className="max-w-64 truncate px-2 py-1.5">
                  {row.description}
                  {row.duplicate && (
                    <Badge variant="secondary" className="ml-1.5 text-[10px]">provável duplicata</Badge>
                  )}
                </td>
                <td className="px-2 py-1.5">
                  <Select
                    value={row.categoryId ?? 'none'}
                    onValueChange={(v) => update(i, { categoryId: v === 'none' ? null : v })}
                  >
                    <SelectTrigger size="sm" className="h-7 w-44 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sem categoria</SelectItem>
                      {categoriesFor(row.type).map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                <td className={`whitespace-nowrap px-2 py-1.5 text-right font-medium tabular-nums ${row.type === 'income' ? 'text-income' : 'text-expense'}`}>
                  {row.type === 'income' ? '+' : '−'}{formatBRL(row.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
