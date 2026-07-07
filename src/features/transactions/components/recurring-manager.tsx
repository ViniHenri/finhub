'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { CalendarOff, Repeat, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatBRL } from '@/core/money';
import { formatDateBR } from '@/core/dates';
import { FREQUENCY_LABELS } from '@/core/recurrence';
import type { RecurringRuleRow } from '../queries';
import { deleteRecurringRule, setRecurringRuleActive, skipNextOccurrence } from '../actions';

export function RecurringManager({ rules }: { rules: RecurringRuleRow[] }) {
  const [pending, startTransition] = useTransition();

  function act(fn: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await fn();
      if (!result.ok) toast.error(result.error ?? 'Erro');
    });
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Repeat className="size-4" /> Recorrências
          {rules.filter((r) => r.active).length > 0 && (
            <span className="rounded-full bg-primary/10 px-1.5 text-xs text-primary">
              {rules.filter((r) => r.active).length}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Recorrências</SheetTitle>
          <SheetDescription>
            Lançamentos gerados automaticamente na data. Crie novas marcando &quot;Repetir&quot; no
            formulário de lançamento.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-2 overflow-y-auto px-4 pb-6">
          {rules.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhuma recorrência ainda.
            </p>
          )}
          {rules.map((rule) => (
            <div key={rule.id} className="rounded-lg border bg-card p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium">{rule.description}</p>
                <span className={`text-sm font-medium tabular-nums ${rule.type === 'income' ? 'text-income' : 'text-expense'}`}>
                  {rule.type === 'income' ? '+' : '−'}
                  {formatBRL(rule.amountCents)}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {FREQUENCY_LABELS[rule.frequency]}
                {rule.intervalCount > 1 && ` (a cada ${rule.intervalCount})`} ·{' '}
                {rule.cardName ?? rule.accountName} · {rule.categoryName ?? 'sem categoria'}
              </p>
              <div className="mt-2 flex items-center justify-between">
                <p className="text-xs">
                  {rule.active ? (
                    <>Próxima: <span className="font-medium">{formatDateBR(rule.nextOccurrence)}</span></>
                  ) : (
                    <span className="text-muted-foreground">Pausada</span>
                  )}
                </p>
                <div className="flex items-center gap-1">
                  {rule.active && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={pending}
                          aria-label="Pular próxima ocorrência"
                          onClick={() => act(() => skipNextOccurrence(rule.id))}
                        >
                          <CalendarOff className="size-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Pular próxima ocorrência</TooltipContent>
                    </Tooltip>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={pending}
                    aria-label="Excluir recorrência"
                    onClick={() => act(() => deleteRecurringRule(rule.id))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                  <Switch
                    checked={rule.active}
                    disabled={pending}
                    onCheckedChange={(checked) => act(() => setRecurringRuleActive(rule.id, checked))}
                    aria-label={rule.active ? 'Pausar' : 'Reativar'}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
