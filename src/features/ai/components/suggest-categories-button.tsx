'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { formatBRL } from '@/core/money';
import { applySuggestions, suggestCategories, type AiSuggestion } from '../actions';

/** Botão "Categorizar com IA": regras locais primeiro, IA só no resto (1 chamada). */
export function SuggestCategoriesButton({ month, uncategorizedCount }: { month: string; uncategorizedCount: number }) {
  const [suggestions, setSuggestions] = useState<AiSuggestion[] | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  if (uncategorizedCount === 0) return null;

  function run() {
    startTransition(async () => {
      const result = await suggestCategories(month);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.suggestions.length === 0) {
        toast.info('Nenhuma sugestão encontrada para os lançamentos sem categoria.');
        return;
      }
      setSuggestions(result.data.suggestions);
      setAccepted(new Set(result.data.suggestions.map((s) => s.transactionId)));
    });
  }

  function apply() {
    if (!suggestions) return;
    const items = suggestions
      .filter((s) => accepted.has(s.transactionId))
      .map((s) => ({
        transactionId: s.transactionId,
        categoryId: s.categoryId,
        source: s.source,
        description: s.description,
      }));
    startTransition(async () => {
      const result = await applySuggestions({ items });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`${result.data.applied} lançamento(s) categorizados.`);
        setSuggestions(null);
      }
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={run} disabled={pending}>
        <Sparkles className="size-4" />
        {pending && !suggestions ? 'Analisando…' : `Categorizar ${uncategorizedCount} com IA`}
      </Button>

      <Dialog open={suggestions !== null} onOpenChange={(open) => !open && setSuggestions(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Sugestões de categoria</DialogTitle>
            <DialogDescription>
              Desmarque o que não concorda. Sugestões aceitas viram regras — da próxima vez é
              automático e sem custo.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-80 space-y-1 overflow-y-auto">
            {(suggestions ?? []).map((s) => (
              <li key={s.transactionId} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent/40">
                <Checkbox
                  checked={accepted.has(s.transactionId)}
                  onCheckedChange={(v) =>
                    setAccepted((current) => {
                      const next = new Set(current);
                      if (v === true) next.add(s.transactionId);
                      else next.delete(s.transactionId);
                      return next;
                    })
                  }
                />
                <span className="min-w-0 flex-1 truncate text-sm">{s.description}</span>
                <span className="text-xs tabular-nums text-muted-foreground">{formatBRL(s.amountCents)}</span>
                <Badge variant={s.source === 'rule' ? 'secondary' : 'default'} className="text-[10px]">
                  {s.categoryName}
                </Badge>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSuggestions(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={apply} disabled={pending || accepted.size === 0}>
              {pending ? 'Aplicando…' : `Aplicar ${accepted.size}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
