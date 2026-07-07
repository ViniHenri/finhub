'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { todayISO } from '@/core/dates';
import { formatBRL, toCents } from '@/core/money';
import type { Account, CardInvoice } from '@/core/types';
import { MoneyInput } from '@/features/shared/components/money-input';
import { payInvoice } from '../actions';

export function PayInvoiceDialog({
  invoice,
  accounts,
  defaultAccountId,
  trigger,
}: {
  invoice: CardInvoice;
  accounts: Account[];
  defaultAccountId: string | null;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [accountId, setAccountId] = useState<string | null>(defaultAccountId ?? accounts[0]?.id ?? null);
  const [amount, setAmount] = useState((invoice.totalCents / 100).toFixed(2).replace('.', ','));
  const [date, setDate] = useState(todayISO());

  function submit() {
    let amountCents: number;
    try {
      amountCents = toCents(amount);
    } catch {
      toast.error('Valor inválido.');
      return;
    }
    startTransition(async () => {
      const result = await payInvoice({ invoiceId: invoice.id, accountId, amountCents, date });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success('Fatura paga.');
        setOpen(false);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Pagar fatura</DialogTitle>
          <DialogDescription>
            Total da fatura: <span className="font-medium tabular-nums">{formatBRL(invoice.totalCents)}</span>.
            O pagamento vira uma despesa na conta escolhida.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Pagar com</Label>
            <Select value={accountId ?? undefined} onValueChange={setAccountId}>
              <SelectTrigger><SelectValue placeholder="Escolha a conta" /></SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name} ({formatBRL(a.balanceCents)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Valor</Label>
              <MoneyInput value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Data</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>Cancelar</Button>
          <Button onClick={submit} disabled={pending || !accountId}>
            {pending ? 'Pagando…' : 'Confirmar pagamento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
