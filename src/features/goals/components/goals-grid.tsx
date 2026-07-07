'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Archive, Flag, Minus, Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { MoreHorizontal } from 'lucide-react';
import { formatDateBR, todayISO } from '@/core/dates';
import { formatBRL, percent, toCents } from '@/core/money';
import type { Goal } from '@/core/types';
import { ColorPicker } from '@/features/shared/components/color-picker';
import { MoneyInput } from '@/features/shared/components/money-input';
import { EmptyState } from '@/features/shared/components/empty-state';
import { addContribution, archiveGoal, createGoal, updateGoal } from '../actions';

type DialogState =
  | { mode: 'closed' }
  | { mode: 'form'; goal?: Goal }
  | { mode: 'contribute'; goal: Goal; direction: 1 | -1 };

export function GoalsGrid({ goals }: { goals: Goal[] }) {
  const [dialog, setDialog] = useState<DialogState>({ mode: 'closed' });
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [amount, setAmount] = useState('');

  function openForm(goal?: Goal) {
    setName(goal?.name ?? '');
    setTarget(goal ? (goal.targetAmountCents / 100).toFixed(2).replace('.', ',') : '');
    setTargetDate(goal?.targetDate ?? '');
    setColor(goal?.color ?? null);
    setDialog({ mode: 'form', goal });
  }

  function submitForm() {
    let targetAmountCents: number;
    try {
      targetAmountCents = toCents(target);
      if (targetAmountCents <= 0) throw new Error();
    } catch {
      toast.error('Valor alvo inválido.');
      return;
    }
    startTransition(async () => {
      const payload = { name, targetAmountCents, targetDate: targetDate || null, color };
      const goal = dialog.mode === 'form' ? dialog.goal : undefined;
      const result = goal ? await updateGoal({ id: goal.id, ...payload }) : await createGoal(payload);
      if (!result.ok) toast.error(result.error);
      else setDialog({ mode: 'closed' });
    });
  }

  function submitContribution() {
    if (dialog.mode !== 'contribute') return;
    let amountCents: number;
    try {
      amountCents = toCents(amount) * dialog.direction;
      if (amountCents === 0) throw new Error();
    } catch {
      toast.error('Valor inválido.');
      return;
    }
    startTransition(async () => {
      const result = await addContribution({ goalId: dialog.goal.id, amountCents, date: todayISO() });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(dialog.direction === 1 ? 'Aporte registrado.' : 'Resgate registrado.');
        setDialog({ mode: 'closed' });
      }
    });
  }

  /** R$ que falta por mês para chegar no alvo até a data. */
  function monthlyNeeded(goal: Goal): string | null {
    if (!goal.targetDate) return null;
    const remaining = goal.targetAmountCents - goal.currentAmountCents;
    if (remaining <= 0) return null;
    const [y, m] = goal.targetDate.split('-').map(Number);
    const now = new Date();
    const monthsLeft = Math.max(1, (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()));
    return `${formatBRL(Math.ceil(remaining / monthsLeft))}/mês até ${formatDateBR(goal.targetDate)}`;
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button size="sm" onClick={() => openForm()}>
          <Plus className="size-4" /> Nova meta
        </Button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={Flag}
          title="Nenhuma meta ainda"
          description="Crie metas de economia — viagem, reserva de emergência, um carro — e acompanhe o progresso."
          action={<Button size="sm" onClick={() => openForm()}><Plus className="size-4" /> Criar meta</Button>}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((goal) => {
            const progress = percent(goal.currentAmountCents, goal.targetAmountCents);
            const needed = monthlyNeeded(goal);
            return (
              <div key={goal.id} className="group rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between">
                  <span
                    className="flex size-9 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: goal.color ?? '#57a773' }}
                  >
                    <Flag className="size-4" />
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100" aria-label="Ações">
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => openForm(goal)}>
                        <Pencil className="size-4" /> Editar
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() =>
                          startTransition(async () => {
                            const result = await archiveGoal(goal.id);
                            if (!result.ok) toast.error(result.error);
                          })
                        }
                      >
                        <Archive className="size-4" /> Arquivar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="mt-2 truncate text-sm font-medium">{goal.name}</p>
                <p className="text-xl font-semibold tabular-nums">
                  {formatBRL(goal.currentAmountCents)}
                  <span className="text-sm font-normal text-muted-foreground"> / {formatBRL(goal.targetAmountCents)}</span>
                </p>
                <Progress value={Math.min(100, progress * 100)} className="mt-2 h-1.5" />
                <p className="mt-1 text-xs text-muted-foreground">
                  {progress >= 1 ? 'Meta atingida! 🎉' : (needed ?? `${(progress * 100).toFixed(0)}% concluído`)}
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setAmount('');
                      setDialog({ mode: 'contribute', goal, direction: 1 });
                    }}
                  >
                    <Plus className="size-3.5" /> Aportar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={goal.currentAmountCents <= 0}
                    onClick={() => {
                      setAmount('');
                      setDialog({ mode: 'contribute', goal, direction: -1 });
                    }}
                  >
                    <Minus className="size-3.5" /> Resgatar
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={dialog.mode !== 'closed'} onOpenChange={(open) => !open && setDialog({ mode: 'closed' })}>
        <DialogContent className="sm:max-w-sm">
          {dialog.mode === 'form' && (
            <>
              <DialogHeader>
                <DialogTitle>{dialog.goal ? 'Editar meta' : 'Nova meta'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Nome</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Reserva de emergência" autoFocus />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Valor alvo</Label>
                    <MoneyInput value={target} onChange={(e) => setTarget(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Prazo (opcional)</Label>
                    <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Cor</Label>
                  <ColorPicker value={color} onChange={setColor} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDialog({ mode: 'closed' })}>Cancelar</Button>
                <Button onClick={submitForm} disabled={pending || !name.trim() || !target}>
                  {pending ? 'Salvando…' : 'Salvar'}
                </Button>
              </DialogFooter>
            </>
          )}
          {dialog.mode === 'contribute' && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {dialog.direction === 1 ? 'Aportar em' : 'Resgatar de'} &quot;{dialog.goal.name}&quot;
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-2">
                <Label>Valor</Label>
                <MoneyInput
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && submitContribution()}
                  autoFocus
                />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDialog({ mode: 'closed' })}>Cancelar</Button>
                <Button onClick={submitContribution} disabled={pending || !amount}>
                  {pending ? 'Salvando…' : 'Confirmar'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
