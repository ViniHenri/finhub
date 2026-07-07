'use client';

import { useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Zap } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { todayISO } from '@/core/dates';
import { toCents } from '@/core/money';
import { matchRule, type MatchableRule } from '@/core/categorization';
import type { Account } from '@/core/types';
import { createTransaction } from '../actions';

/**
 * Fast lane: descrição → valor → Enter. Despesa de hoje na conta padrão,
 * categoria sugerida pelas regras aprendidas. Meta: lançar em < 5 segundos.
 */
export function QuickAddInline({
  defaultAccount,
  rules,
}: {
  defaultAccount: Account | null;
  rules: MatchableRule[];
}) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [pending, startTransition] = useTransition();
  const descriptionRef = useRef<HTMLInputElement>(null);

  const account = defaultAccount;
  if (!account) return null;

  const matched = description.length >= 3 ? matchRule(description, rules) : null;

  function submit() {
    if (!account || !description.trim() || !amount) return;
    let amountCents: number;
    try {
      amountCents = toCents(amount);
      if (amountCents <= 0) throw new Error();
    } catch {
      toast.error('Valor inválido.');
      return;
    }
    const payload = {
      type: 'expense' as const,
      description: description.trim(),
      amountCents,
      date: todayISO(),
      dueDate: null,
      status: 'cleared' as const,
      accountId: account.id,
      cardId: null,
      categoryId: matched?.categoryId ?? null,
      responsibleUserId: null,
      tagIds: [],
      notes: null,
    };
    // otimista: limpa já e devolve o foco para emendar o próximo
    setDescription('');
    setAmount('');
    descriptionRef.current?.focus();
    startTransition(async () => {
      const result = await createTransaction(payload);
      if (!result.ok) toast.error(`Falhou: ${payload.description} — ${result.error}`);
    });
  }

  return (
    <div className="mb-4 flex items-center gap-2 rounded-lg border border-dashed bg-card px-3 py-2">
      <Zap className="size-4 shrink-0 text-pending" />
      <Input
        ref={descriptionRef}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder={`Lançamento rápido em ${account.name} (despesa de hoje)`}
        className="h-8 border-0 shadow-none focus-visible:ring-0"
        disabled={pending}
      />
      {matched && (
        <span className="hidden whitespace-nowrap text-xs text-muted-foreground sm:block">
          sugerido pela regra
        </span>
      )}
      <Input
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="0,00"
        inputMode="decimal"
        className="h-8 w-28 border-0 text-right tabular-nums shadow-none focus-visible:ring-0"
        disabled={pending}
      />
      <kbd className="hidden rounded border bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground sm:block">
        Enter
      </kbd>
    </div>
  );
}
