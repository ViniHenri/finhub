'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Check, Copy, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { formatBRL, percent, toCents } from '@/core/money';
import { formatMonthLabel } from '@/core/dates';
import type { Category, ISODate } from '@/core/types';
import { MoneyInput } from '@/features/shared/components/money-input';
import { copyBudgetsFromPreviousMonth, deleteBudget, upsertBudget } from '../actions';

export interface BudgetLine {
  category: Category;
  amountCents: number | null; // null = sem orçamento definido
  spentCents: number;
}

export function BudgetList({ lines, month }: { lines: BudgetLine[]; month: ISODate }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [pending, startTransition] = useTransition();

  function save(categoryId: string) {
    let amountCents: number;
    try {
      amountCents = toCents(value);
      if (amountCents <= 0) throw new Error();
    } catch {
      toast.error('Valor inválido.');
      return;
    }
    startTransition(async () => {
      const result = await upsertBudget({ categoryId, month, amountCents });
      if (!result.ok) toast.error(result.error);
      else setEditing(null);
    });
  }

  const withBudget = lines.filter((l) => l.amountCents !== null);
  const withoutBudget = lines.filter((l) => l.amountCents === null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {withBudget.length === 0
            ? `Nenhum orçamento definido para ${formatMonthLabel(month)}.`
            : `${withBudget.length} orçamento${withBudget.length > 1 ? 's' : ''} em ${formatMonthLabel(month)}.`}
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await copyBudgetsFromPreviousMonth(month);
              if (!result.ok) toast.error(result.error);
              else if (result.data.copied === 0) toast.info('Nada novo para copiar do mês anterior.');
              else toast.success(`${result.data.copied} orçamento(s) copiado(s).`);
            })
          }
        >
          <Copy className="size-4" /> Copiar do mês anterior
        </Button>
      </div>

      {withBudget.length > 0 && (
        <ul className="divide-y rounded-lg border bg-card">
          {withBudget.map((line) => {
            const usage = percent(line.spentCents, line.amountCents!);
            const remaining = line.amountCents! - line.spentCents;
            return (
              <li key={line.category.id} className="group space-y-1.5 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: line.category.color }} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{line.category.name}</span>
                  {editing === line.category.id ? (
                    <div className="flex items-center gap-1">
                      <div className="w-32">
                        <MoneyInput
                          value={value}
                          onChange={(e) => setValue(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && save(line.category.id)}
                          autoFocus
                        />
                      </div>
                      <Button size="icon" variant="ghost" disabled={pending} onClick={() => save(line.category.id)} aria-label="Salvar">
                        <Check className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm tabular-nums">
                        {formatBRL(line.spentCents)}{' '}
                        <span className="text-muted-foreground">/ {formatBRL(line.amountCents!)}</span>
                      </span>
                      <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Editar orçamento"
                          onClick={() => {
                            setEditing(line.category.id);
                            setValue((line.amountCents! / 100).toFixed(2).replace('.', ','));
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Remover orçamento"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const result = await deleteBudget(line.category.id, month);
                              if (!result.ok) toast.error(result.error);
                            })
                          }
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
                <Progress
                  value={Math.min(100, usage * 100)}
                  className={`h-1.5 ${usage > 1 ? '[&>[data-slot=progress-indicator]]:bg-expense' : usage >= 0.8 ? '[&>[data-slot=progress-indicator]]:bg-pending' : ''}`}
                />
                <p className={`text-xs ${remaining < 0 ? 'font-medium text-expense' : 'text-muted-foreground'}`}>
                  {remaining >= 0
                    ? `${formatBRL(remaining)} disponíveis`
                    : `${formatBRL(-remaining)} acima do orçamento`}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {withoutBudget.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">Sem orçamento</h3>
          <ul className="divide-y rounded-lg border bg-card">
            {withoutBudget.map((line) => (
              <li key={line.category.id} className="flex items-center gap-2 px-4 py-2.5">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: line.category.color }} />
                <span className="min-w-0 flex-1 truncate text-sm">{line.category.name}</span>
                {line.spentCents > 0 && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    gasto: {formatBRL(line.spentCents)}
                  </span>
                )}
                {editing === line.category.id ? (
                  <div className="flex items-center gap-1">
                    <div className="w-32">
                      <MoneyInput
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && save(line.category.id)}
                        autoFocus
                      />
                    </div>
                    <Button size="icon" variant="ghost" disabled={pending} onClick={() => save(line.category.id)} aria-label="Salvar">
                      <Check className="size-4" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => {
                      setEditing(line.category.id);
                      setValue('');
                    }}
                  >
                    Definir
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
