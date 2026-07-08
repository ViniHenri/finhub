'use client';

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeftRight, CalendarClock, Check, CircleDashed, CreditCard, MoreHorizontal,
  Pencil, Trash2, X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { formatBRL } from '@/core/money';
import { formatDateBR, todayISO } from '@/core/dates';
import { isOverdue } from '@/core/types';
import type { Category, Member, Transaction } from '@/core/types';
import { cn } from '@/lib/utils';
import {
  categorizeManyTransactions, deleteManyTransactions, deleteTransaction, toggleTransactionStatus,
} from '../actions';
import { TransactionDialog, type TransactionDialogData } from './transaction-dialog';

function amountColor(t: Transaction): string {
  if (t.type === 'income') return 'text-income';
  if (t.type === 'expense') return 'text-expense';
  return 'text-muted-foreground';
}

function signedAmount(t: Transaction): string {
  const value = formatBRL(t.amountCents);
  if (t.type === 'income' || t.type === 'transfer_in') return `+${value}`;
  return `−${value}`;
}

export function TransactionsTable({
  transactions,
  dialogData,
  members,
}: {
  transactions: Transaction[];
  dialogData: TransactionDialogData;
  members: Member[];
}) {
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const today = todayISO();

  const categories: Category[] = dialogData.categories;

  const groups = useMemo(() => {
    const byDay = new Map<string, Transaction[]>();
    for (const t of transactions) {
      (byDay.get(t.date) ?? byDay.set(t.date, []).get(t.date)!).push(t);
    }
    return [...byDay.entries()];
  }, [transactions]);

  const allSelected = transactions.length > 0 && selected.size === transactions.length;

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelected(allSelected ? new Set() : new Set(transactions.map((t) => t.id)));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function toggleStatus(t: Transaction) {
    startTransition(async () => {
      const result = await toggleTransactionStatus(t.id);
      if (!result.ok) toast.error(result.error);
    });
  }

  function remove(t: Transaction, scope: 'single' | 'installment_group' | 'transfer_pair') {
    startTransition(async () => {
      const result = await deleteTransaction(t.id, scope);
      if (!result.ok) toast.error(result.error);
      else toast.success('Excluído.');
    });
  }

  function bulkDelete() {
    const ids = [...selected];
    startTransition(async () => {
      const result = await deleteManyTransactions(ids);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`${result.data.removed} lançamento(s) excluído(s).`);
        clearSelection();
      }
    });
  }

  function bulkCategorize(categoryId: string | null) {
    const ids = [...selected];
    startTransition(async () => {
      const result = await categorizeManyTransactions(ids, categoryId);
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`${ids.length} lançamento(s) recategorizado(s).`);
        clearSelection();
      }
    });
  }

  function memberInitial(userId: string | null): string | null {
    if (!userId) return null;
    const member = members.find((m) => m.userId === userId);
    return member ? member.fullName.charAt(0).toUpperCase() : null;
  }

  return (
    <>
      {/* barra de ações em massa — só aparece com algo selecionado */}
      {selected.size > 0 && (
        <div className="sticky top-14 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2 shadow-sm">
          <span className="text-sm font-medium">{selected.size} selecionado(s)</span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">categoria:</span>
            <Select onValueChange={(v) => bulkCategorize(v === 'none' ? null : v)}>
              <SelectTrigger size="sm" className="h-7 w-40 text-xs">
                <SelectValue placeholder="Definir…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sem categoria</SelectItem>
                {categories
                  .filter((c) => !c.archived)
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <Button variant="destructive" size="sm" className="h-7" disabled={pending} onClick={bulkDelete}>
            <Trash2 className="size-3.5" /> Excluir {selected.size}
          </Button>
          <Button variant="ghost" size="sm" className="h-7" onClick={clearSelection}>
            <X className="size-3.5" /> Limpar
          </Button>
        </div>
      )}

      {/* selecionar todos */}
      <div className="mb-2 flex items-center gap-2 px-1">
        <Checkbox
          checked={allSelected}
          onCheckedChange={toggleSelectAll}
          aria-label="Selecionar todos"
        />
        <span className="text-xs text-muted-foreground">
          {allSelected ? 'Todos selecionados' : `Selecionar todos (${transactions.length})`}
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        {groups.map(([date, items]) => (
          <div key={date}>
            <div className="border-b bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
              {formatDateBR(date)}
            </div>
            <ul className="divide-y">
              {items.map((t) => {
                const overdue = isOverdue(t, today);
                const isTransfer = t.type === 'transfer_in' || t.type === 'transfer_out';
                const canToggleStatus = !isTransfer && !t.card;
                const isChecked = selected.has(t.id);
                return (
                  <li
                    key={t.id}
                    className={cn(
                      'group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40',
                      isChecked && 'bg-primary/5',
                      t.status === 'pending' && !isChecked && 'bg-pending/5',
                    )}
                  >
                    {/* seleção em massa */}
                    <Checkbox
                      checked={isChecked}
                      onCheckedChange={() => toggleSelect(t.id)}
                      aria-label={`Selecionar ${t.description}`}
                    />

                    {/* ícone de tipo/status */}
                    <span className="flex size-4 items-center justify-center">
                      {isTransfer ? (
                        <ArrowLeftRight className="size-3.5 text-transfer" />
                      ) : t.card ? (
                        <CreditCard className="size-3.5 text-muted-foreground" />
                      ) : t.status === 'pending' ? (
                        <CircleDashed className="size-3.5 text-pending" />
                      ) : (
                        <Check className="size-3.5 text-income" />
                      )}
                    </span>

                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: t.category?.color ?? 'var(--border)' }}
                      title={t.category?.name ?? 'Sem categoria'}
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">
                        {t.description}
                        {t.installment && (
                          <span className="ml-1.5 text-xs text-muted-foreground">
                            {t.installment.number}/{t.installment.total}
                          </span>
                        )}
                      </p>
                      <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                        {t.category?.name ?? 'Sem categoria'} · {t.card?.name ?? t.account?.name}
                        {overdue && (
                          <span className="flex items-center gap-0.5 font-medium text-expense">
                            <CalendarClock className="size-3" /> vencida
                          </span>
                        )}
                        {t.status === 'pending' && !overdue && t.dueDate && (
                          <span className="text-pending">vence {formatDateBR(t.dueDate)}</span>
                        )}
                      </p>
                    </div>

                    {t.tags.map((tag) => (
                      <Badge key={tag.id} variant="outline" className="hidden text-[10px] sm:inline-flex">
                        {tag.name}
                      </Badge>
                    ))}

                    {memberInitial(t.responsibleUserId) && (
                      <span className="hidden size-5 items-center justify-center rounded-full bg-muted text-[10px] font-medium sm:flex">
                        {memberInitial(t.responsibleUserId)}
                      </span>
                    )}

                    <span className={cn('text-sm font-medium tabular-nums', amountColor(t))}>
                      {signedAmount(t)}
                    </span>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100"
                          aria-label="Ações"
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {!isTransfer && (
                          <DropdownMenuItem onSelect={() => setEditTx(t)}>
                            <Pencil className="size-4" /> Editar
                          </DropdownMenuItem>
                        )}
                        {canToggleStatus && (
                          <DropdownMenuItem onSelect={() => toggleStatus(t)}>
                            {t.status === 'cleared' ? (
                              <><CircleDashed className="size-4" /> Marcar como pendente</>
                            ) : (
                              <><Check className="size-4" /> Marcar como pago</>
                            )}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        {isTransfer ? (
                          <DropdownMenuItem variant="destructive" onSelect={() => remove(t, 'transfer_pair')}>
                            <Trash2 className="size-4" /> Excluir transferência
                          </DropdownMenuItem>
                        ) : t.installment ? (
                          <>
                            <DropdownMenuItem variant="destructive" onSelect={() => remove(t, 'single')}>
                              <Trash2 className="size-4" /> Excluir só esta parcela
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={() => remove(t, 'installment_group')}>
                              <Trash2 className="size-4" /> Excluir todas as parcelas
                            </DropdownMenuItem>
                          </>
                        ) : (
                          <DropdownMenuItem variant="destructive" onSelect={() => remove(t, 'single')}>
                            <Trash2 className="size-4" /> Excluir
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {editTx && (
        <TransactionDialog
          data={dialogData}
          open={Boolean(editTx)}
          onOpenChange={(open) => !open && setEditTx(null)}
          transaction={editTx}
        />
      )}
    </>
  );
}
