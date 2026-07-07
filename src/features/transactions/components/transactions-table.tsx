'use client';

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeftRight, CalendarClock, CreditCard, MoreHorizontal, Pencil, Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatBRL } from '@/core/money';
import { formatDateBR, todayISO } from '@/core/dates';
import { isOverdue } from '@/core/types';
import type { Member, Transaction } from '@/core/types';
import { cn } from '@/lib/utils';
import { deleteTransaction, toggleTransactionStatus } from '../actions';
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
  const [pending, startTransition] = useTransition();
  const today = todayISO();

  const groups = useMemo(() => {
    const byDay = new Map<string, Transaction[]>();
    for (const t of transactions) {
      (byDay.get(t.date) ?? byDay.set(t.date, []).get(t.date)!).push(t);
    }
    return [...byDay.entries()];
  }, [transactions]);

  function toggle(t: Transaction) {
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

  function memberInitial(userId: string | null): string | null {
    if (!userId) return null;
    const member = members.find((m) => m.userId === userId);
    return member ? member.fullName.charAt(0).toUpperCase() : null;
  }

  return (
    <>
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
                return (
                  <li
                    key={t.id}
                    className={cn(
                      'group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40',
                      t.status === 'pending' && 'bg-pending/5',
                    )}
                  >
                    {/* status (só p/ lançamentos de conta, não transferência) */}
                    {!isTransfer && !t.card ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>
                            <Checkbox
                              checked={t.status === 'cleared'}
                              disabled={pending}
                              onCheckedChange={() => toggle(t)}
                              aria-label={t.status === 'cleared' ? 'Marcar como pendente' : 'Marcar como pago'}
                            />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>
                          {t.status === 'cleared' ? 'Efetivado — clique para voltar a pendente' : 'Pendente — clique para efetivar'}
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      <span className="flex size-4 items-center justify-center">
                        {isTransfer ? (
                          <ArrowLeftRight className="size-3.5 text-transfer" />
                        ) : (
                          <CreditCard className="size-3.5 text-muted-foreground" />
                        )}
                      </span>
                    )}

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
