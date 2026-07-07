'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { FileUp, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import type { Account, CreditCard } from '@/core/types';
import { createImportBatch } from '../actions';

export function ImportUploader({ accounts, cards }: { accounts: Account[]; cards: CreditCard[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [destination, setDestination] = useState<string>(accounts[0] ? `acc:${accounts[0].id}` : '');
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<string>('');

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    contentRef.current = await file.text();
    setFileName(file.name);
  }

  function submit() {
    if (!fileName || !contentRef.current || !destination) return;
    const format = fileName.toLowerCase().endsWith('.ofx') ? 'ofx' : 'csv';
    const isCard = destination.startsWith('card:');
    const id = destination.slice(destination.indexOf(':') + 1);
    startTransition(async () => {
      const result = await createImportBatch({
        fileName,
        format,
        content: contentRef.current,
        accountId: isCard ? null : id,
        cardId: isCard ? id : null,
      });
      if (!result.ok) toast.error(result.error);
      else router.push(`/importar/${result.data.batchId}`);
    });
  }

  return (
    <div className="space-y-4 rounded-lg border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Destino</Label>
          <Select value={destination} onValueChange={setDestination}>
            <SelectTrigger><SelectValue placeholder="Conta ou cartão" /></SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Contas</SelectLabel>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={`acc:${a.id}`}>{a.name}</SelectItem>
                ))}
              </SelectGroup>
              {cards.length > 0 && (
                <SelectGroup>
                  <SelectLabel>Cartões (fatura)</SelectLabel>
                  {cards.map((c) => (
                    <SelectItem key={c.id} value={`card:${c.id}`}>{c.name}</SelectItem>
                  ))}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Arquivo (CSV ou OFX)</Label>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.ofx,.txt"
            className="hidden"
            onChange={onFileChange}
          />
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start font-normal"
            onClick={() => fileRef.current?.click()}
          >
            <FileUp className="size-4" />
            {fileName ?? 'Escolher arquivo do banco…'}
          </Button>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Exportar o extrato: app do banco → extrato → exportar CSV/OFX. Duplicatas são detectadas
          automaticamente — importar o mesmo arquivo duas vezes não duplica lançamentos.
        </p>
        <Button onClick={submit} disabled={pending || !fileName || !destination}>
          <Upload className="size-4" /> {pending ? 'Lendo…' : 'Continuar'}
        </Button>
      </div>
    </div>
  );
}
