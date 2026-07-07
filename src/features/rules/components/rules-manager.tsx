'use client';

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { FlaskConical, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { matchRule } from '@/core/categorization';
import type { Category } from '@/core/types';
import { createRule, deleteRule } from '../actions';

export interface RuleRow {
  id: string;
  matcher: string;
  categoryId: string;
  source: 'user' | 'ai' | 'system';
  priority: number;
  hits: number;
}

const SOURCE_LABEL = { user: 'manual', ai: 'aprendida (IA)', system: 'padrão' } as const;

export function RulesManager({ rules, categories }: { rules: RuleRow[]; categories: Category[] }) {
  const [matcher, setMatcher] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [test, setTest] = useState('');
  const [pending, startTransition] = useTransition();

  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? '—';
  const categoryColor = (id: string) => categories.find((c) => c.id === id)?.color ?? '#8b8b8b';

  const testResult = useMemo(() => {
    if (test.trim().length < 2) return null;
    return matchRule(test, rules);
  }, [test, rules]);

  return (
    <div className="max-w-2xl space-y-8">
      <p className="text-sm text-muted-foreground">
        Se a descrição de um lançamento contém o texto do matcher, a categoria é aplicada
        automaticamente (no lançamento rápido e nas importações). Regras também são aprendidas
        quando você categoriza manualmente ou aceita sugestões da IA.
      </p>

      {/* criar regra */}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await createRule({ matcher, categoryId });
            if (!result.ok) toast.error(result.error);
            else {
              toast.success('Regra criada.');
              setMatcher('');
            }
          });
        }}
      >
        <div className="min-w-40 flex-1 space-y-1.5">
          <Label htmlFor="rule-matcher">Se a descrição contém…</Label>
          <Input id="rule-matcher" value={matcher} onChange={(e) => setMatcher(e.target.value)} placeholder="ifood" />
        </div>
        <div className="min-w-40 flex-1 space-y-1.5">
          <Label>…aplicar a categoria</Label>
          <Select value={categoryId ?? undefined} onValueChange={setCategoryId}>
            <SelectTrigger><SelectValue placeholder="Escolher" /></SelectTrigger>
            <SelectContent>
              {categories
                .filter((c) => !c.archived)
                .map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={pending || !matcher.trim() || !categoryId}>
          <Plus className="size-4" /> Criar
        </Button>
      </form>

      {/* testar */}
      <div className="space-y-1.5 rounded-lg border border-dashed bg-card p-3">
        <Label htmlFor="rule-test" className="flex items-center gap-1.5">
          <FlaskConical className="size-3.5" /> Testar uma descrição
        </Label>
        <Input
          id="rule-test"
          value={test}
          onChange={(e) => setTest(e.target.value)}
          placeholder="IFOOD *RESTAURANTE 123"
        />
        {test.trim().length >= 2 && (
          <p className="text-xs text-muted-foreground">
            {testResult ? (
              <>
                Regra <span className="font-mono">{testResult.matcher}</span> →{' '}
                <span className="font-medium" style={{ color: categoryColor(testResult.categoryId) }}>
                  {categoryName(testResult.categoryId)}
                </span>
              </>
            ) : (
              'Nenhuma regra corresponde — cairia no fallback de IA (se ativo).'
            )}
          </p>
        )}
      </div>

      {/* lista */}
      <ul className="divide-y rounded-lg border bg-card">
        {rules.length === 0 && (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma regra ainda.</li>
        )}
        {rules.map((rule) => (
          <li key={rule.id} className="group flex items-center gap-3 px-4 py-2">
            <code className="min-w-0 flex-1 truncate text-sm">{rule.matcher}</code>
            <span className="flex items-center gap-1.5 text-sm">
              <span className="size-2 rounded-full" style={{ backgroundColor: categoryColor(rule.categoryId) }} />
              {categoryName(rule.categoryId)}
            </span>
            <Badge variant="secondary" className="text-[10px]">{SOURCE_LABEL[rule.source]}</Badge>
            {rule.hits > 0 && (
              <span className="text-xs tabular-nums text-muted-foreground">{rule.hits}×</span>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label="Excluir regra"
              className="opacity-0 group-hover:opacity-100"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await deleteRule(rule.id);
                  if (!result.ok) toast.error(result.error);
                })
              }
            >
              <Trash2 className="size-3.5" />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
