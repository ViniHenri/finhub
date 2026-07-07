'use client';

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { todayISO } from '@/core/dates';
import { toCents } from '@/core/money';
import type { Account, Category, CreditCard, Member, Tag, Transaction } from '@/core/types';
import { MoneyInput } from '@/features/shared/components/money-input';
import { cn } from '@/lib/utils';
import {
  createInstallmentPurchase,
  createRecurringRule,
  createTransaction,
  createTransfer,
  updateTransaction,
} from '../actions';

export interface TransactionDialogData {
  accounts: Account[];
  cards: CreditCard[];
  categories: Category[];
  members: Member[];
  tags: Tag[];
}

type Tab = 'expense' | 'income' | 'transfer';

export function TransactionDialog({
  data,
  open,
  onOpenChange,
  initialTab = 'expense',
  transaction,
}: {
  data: TransactionDialogData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab?: Tab;
  /** presente = modo edição (income/expense apenas) */
  transaction?: Transaction;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* corpo desmontado quando fechado: estado zera a cada abertura, sem effects */}
        {open && (
          <TransactionDialogBody
            data={data}
            initialTab={initialTab}
            transaction={transaction}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function TransactionDialogBody({
  data,
  initialTab,
  transaction,
  onClose,
}: {
  data: TransactionDialogData;
  initialTab: Tab;
  transaction?: Transaction;
  onClose: () => void;
}) {
  const editing = Boolean(transaction);
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>(
    transaction ? (transaction.type === 'income' ? 'income' : 'expense') : initialTab,
  );

  // campos comuns (inicializados na montagem a partir da transação em edição)
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [amount, setAmount] = useState(
    transaction ? (transaction.amountCents / 100).toFixed(2).replace('.', ',') : '',
  );
  const [date, setDate] = useState(transaction?.date ?? todayISO());
  const [categoryId, setCategoryId] = useState<string | null>(transaction?.category?.id ?? null);
  const [responsible, setResponsible] = useState<string | null>(transaction?.responsibleUserId ?? null);
  const [tagIds, setTagIds] = useState<string[]>(transaction?.tags.map((t) => t.id) ?? []);
  const [notes, setNotes] = useState(transaction?.notes ?? '');

  // origem: "acc:<id>" | "card:<id>"
  const [source, setSource] = useState<string>(
    transaction
      ? transaction.card
        ? `card:${transaction.card.id}`
        : `acc:${transaction.account?.id}`
      : data.accounts[0]
        ? `acc:${data.accounts[0].id}`
        : '',
  );
  const [scheduled, setScheduled] = useState(transaction?.status === 'pending');
  const [dueDate, setDueDate] = useState(transaction?.dueDate ?? transaction?.date ?? todayISO());
  const [installments, setInstallments] = useState('1');

  // recorrência
  const [repeat, setRepeat] = useState(false);
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');

  // transferência
  const [fromAccountId, setFromAccountId] = useState<string | null>(data.accounts[0]?.id ?? null);
  const [toAccountId, setToAccountId] = useState<string | null>(data.accounts[1]?.id ?? null);

  const kind = tab === 'income' ? 'income' : 'expense';
  const categoriesForKind = useMemo(
    () => data.categories.filter((c) => c.kind === kind && !c.archived),
    [data.categories, kind],
  );
  const isCard = source.startsWith('card:');
  const sourceId = source.slice(source.indexOf(':') + 1);
  const installmentsCount = Number(installments) || 1;

  function submit() {
    let amountCents: number;
    try {
      amountCents = toCents(amount);
      if (amountCents <= 0) throw new Error();
    } catch {
      toast.error('Valor inválido.');
      return;
    }

    startTransition(async () => {
      let result;
      if (tab === 'transfer') {
        result = await createTransfer({
          fromAccountId,
          toAccountId,
          amountCents,
          date,
          description: description || null,
        });
      } else if (editing) {
        result = await updateTransaction({
          id: transaction!.id,
          description,
          amountCents,
          date,
          dueDate: scheduled ? dueDate : null,
          status: scheduled ? 'pending' : 'cleared',
          categoryId,
          responsibleUserId: responsible,
          tagIds,
          notes: notes || null,
        });
      } else if (isCard && installmentsCount > 1) {
        result = await createInstallmentPurchase({
          cardId: sourceId,
          description,
          totalCents: amountCents,
          count: installmentsCount,
          firstDate: date,
          categoryId,
          responsibleUserId: responsible,
        });
      } else if (repeat) {
        result = await createRecurringRule({
          description,
          amountCents,
          type: kind,
          frequency,
          intervalCount: 1,
          startDate: date,
          endDate: null,
          accountId: isCard ? null : sourceId,
          cardId: isCard ? sourceId : null,
          categoryId,
          responsibleUserId: responsible,
        });
      } else {
        result = await createTransaction({
          type: kind,
          description,
          amountCents,
          date,
          dueDate: scheduled ? dueDate : null,
          status: scheduled ? 'pending' : 'cleared',
          accountId: isCard ? null : sourceId,
          cardId: isCard ? sourceId : null,
          categoryId,
          responsibleUserId: responsible,
          tagIds,
          notes: notes || null,
        });
      }

      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        tab === 'transfer'
          ? 'Transferência registrada.'
          : repeat
            ? 'Recorrência criada — os lançamentos serão gerados automaticamente.'
            : editing
              ? 'Lançamento atualizado.'
              : 'Lançamento registrado.',
      );
      onClose();
    });
  }

  const TABS: Array<{ id: Tab; label: string; icon: typeof ArrowUpRight; className: string }> = [
    { id: 'expense', label: 'Despesa', icon: ArrowDownLeft, className: 'data-[active=true]:text-expense' },
    { id: 'income', label: 'Receita', icon: ArrowUpRight, className: 'data-[active=true]:text-income' },
    { id: 'transfer', label: 'Transferência', icon: ArrowLeftRight, className: 'data-[active=true]:text-transfer' },
  ];

  return (
    <>
        <DialogHeader>
          <DialogTitle>{editing ? 'Editar lançamento' : 'Novo lançamento'}</DialogTitle>
          <DialogDescription className="sr-only">Registre receitas, despesas e transferências.</DialogDescription>
        </DialogHeader>

        {!editing && (
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                data-active={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors',
                  'data-[active=true]:bg-background data-[active=true]:font-medium data-[active=true]:shadow-sm',
                  t.className,
                )}
              >
                <t.icon className="size-3.5" /> {t.label}
              </button>
            ))}
          </div>
        )}

        {tab === 'transfer' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>De</Label>
                <Select value={fromAccountId ?? undefined} onValueChange={setFromAccountId}>
                  <SelectTrigger><SelectValue placeholder="Conta origem" /></SelectTrigger>
                  <SelectContent>
                    {data.accounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Para</Label>
                <Select value={toAccountId ?? undefined} onValueChange={setToAccountId}>
                  <SelectTrigger><SelectValue placeholder="Conta destino" /></SelectTrigger>
                  <SelectContent>
                    {data.accounts
                      .filter((a) => a.id !== fromAccountId)
                      .map((a) => (
                        <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Valor</Label>
                <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
              </div>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Descrição (opcional)</Label>
              <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Transferência" />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-[1fr_140px] gap-3">
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={kind === 'expense' ? 'Mercado, aluguel…' : 'Salário, freelance…'}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label>Valor</Label>
                <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{kind === 'expense' ? 'Pagar com' : 'Receber em'}</Label>
                <Select value={source} onValueChange={setSource} disabled={editing}>
                  <SelectTrigger><SelectValue placeholder="Conta ou cartão" /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Contas</SelectLabel>
                      {data.accounts.map((a) => (
                        <SelectItem key={a.id} value={`acc:${a.id}`}>{a.name}</SelectItem>
                      ))}
                    </SelectGroup>
                    {kind === 'expense' && data.cards.length > 0 && (
                      <SelectGroup>
                        <SelectLabel>Cartões</SelectLabel>
                        {data.cards.map((c) => (
                          <SelectItem key={c.id} value={`card:${c.id}`}>{c.name}</SelectItem>
                        ))}
                      </SelectGroup>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Select value={categoryId ?? 'none'} onValueChange={(v) => setCategoryId(v === 'none' ? null : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem categoria</SelectItem>
                    {categoriesForKind.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <span className="flex items-center gap-2">
                          <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} />
                          {c.name}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>De quem é</Label>
                <Select value={responsible ?? 'shared'} onValueChange={(v) => setResponsible(v === 'shared' ? null : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="shared">Compartilhado</SelectItem>
                    {data.members.map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>{m.fullName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {isCard && !editing && (
              <div className="space-y-2">
                <Label>Parcelas</Label>
                <Select value={installments} onValueChange={setInstallments}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">À vista</SelectItem>
                    {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                      <SelectItem key={n} value={String(n)}>{n}x</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {!isCard && (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="scheduled"
                  checked={scheduled}
                  onCheckedChange={(v) => setScheduled(v === true)}
                />
                <Label htmlFor="scheduled" className="font-normal">
                  {kind === 'expense' ? 'Conta a pagar (agendar)' : 'Conta a receber (agendar)'}
                </Label>
                {scheduled && (
                  <Input
                    type="date"
                    className="ml-auto w-40"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                )}
              </div>
            )}

            {!editing && installmentsCount === 1 && (
              <div className="flex items-center gap-2">
                <Checkbox id="repeat" checked={repeat} onCheckedChange={(v) => setRepeat(v === true)} />
                <Label htmlFor="repeat" className="flex items-center gap-1.5 font-normal">
                  <Repeat className="size-3.5" /> Repetir
                </Label>
                {repeat && (
                  <Select value={frequency} onValueChange={(v) => setFrequency(v as typeof frequency)}>
                    <SelectTrigger className="ml-auto w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Todo dia</SelectItem>
                      <SelectItem value="weekly">Toda semana</SelectItem>
                      <SelectItem value="monthly">Todo mês</SelectItem>
                      <SelectItem value="yearly">Todo ano</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {data.tags.length > 0 && (
              <div className="space-y-2">
                <Label>Etiquetas</Label>
                <div className="flex flex-wrap gap-1.5">
                  {data.tags.map((tag) => {
                    const selected = tagIds.includes(tag.id);
                    return (
                      <Badge
                        key={tag.id}
                        variant={selected ? 'default' : 'outline'}
                        className="cursor-pointer select-none"
                        onClick={() =>
                          setTagIds((ids) =>
                            selected ? ids.filter((id) => id !== tag.id) : [...ids, tag.id],
                          )
                        }
                      >
                        {tag.name}
                      </Badge>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>Notas (opcional)</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            disabled={pending || (tab !== 'transfer' && !description.trim()) || !amount}
          >
            {pending ? 'Salvando…' : editing ? 'Salvar' : 'Registrar'}
          </Button>
        </DialogFooter>
    </>
  );
}
