'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Archive, GitMerge, Pencil, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { MoreHorizontal } from 'lucide-react';
import type { Category, CategoryKind } from '@/core/types';
import { ColorPicker } from '@/features/shared/components/color-picker';
import { PICKER_COLORS } from '@/features/shared/colors';
import { createCategory, mergeCategories, setCategoryArchived, updateCategory } from '../actions';

type DialogState =
  | { mode: 'closed' }
  | { mode: 'create'; kind: CategoryKind }
  | { mode: 'edit'; category: Category }
  | { mode: 'merge'; category: Category };

export function CategoryManager({ categories }: { categories: Category[] }) {
  const [dialog, setDialog] = useState<DialogState>({ mode: 'closed' });
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(PICKER_COLORS[0]);
  const [mergeTarget, setMergeTarget] = useState<string | null>(null);

  function openCreate(kind: CategoryKind) {
    setName('');
    setColor(PICKER_COLORS[categories.length % PICKER_COLORS.length]);
    setDialog({ mode: 'create', kind });
  }

  function openEdit(category: Category) {
    setName(category.name);
    setColor(category.color);
    setDialog({ mode: 'edit', category });
  }

  function submit() {
    startTransition(async () => {
      let result;
      if (dialog.mode === 'create') {
        result = await createCategory({ name, kind: dialog.kind, color, parentId: null });
      } else if (dialog.mode === 'edit') {
        result = await updateCategory({ id: dialog.category.id, name, color });
      } else if (dialog.mode === 'merge' && mergeTarget) {
        result = await mergeCategories({ sourceId: dialog.category.id, targetId: mergeTarget });
      } else {
        return;
      }
      if (!result.ok) toast.error(result.error);
      else {
        toast.success('Pronto.');
        setDialog({ mode: 'closed' });
      }
    });
  }

  function archive(category: Category) {
    startTransition(async () => {
      const result = await setCategoryArchived(category.id, true);
      if (!result.ok) toast.error(result.error);
      else toast.success(`"${category.name}" arquivada.`);
    });
  }

  function renderSection(kind: CategoryKind, title: string) {
    const items = categories.filter((c) => c.kind === kind && !c.archived);
    const mergeCandidates = (source: Category) =>
      categories.filter((c) => c.kind === kind && !c.archived && c.id !== source.id);

    return (
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-medium">{title}</h3>
          <Button variant="ghost" size="sm" onClick={() => openCreate(kind)}>
            <Plus className="size-3.5" /> Adicionar
          </Button>
        </div>
        <ul className="divide-y rounded-lg border bg-card">
          {items.map((category) => (
            <li key={category.id} className="group flex items-center gap-3 px-3 py-2">
              <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: category.color }} />
              <span className="min-w-0 flex-1 truncate text-sm">{category.name}</span>
              {category.isSystem && (
                <Badge variant="secondary" className="text-[10px]">padrão</Badge>
              )}
              <div className="flex items-center opacity-0 transition-opacity group-hover:opacity-100">
                <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => openEdit(category)}>
                  <Pencil className="size-3.5" />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="Mais ações" disabled={pending}>
                      <MoreHorizontal className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() => {
                        setMergeTarget(mergeCandidates(category)[0]?.id ?? null);
                        setDialog({ mode: 'merge', category });
                      }}
                    >
                      <GitMerge className="size-4" /> Mesclar em outra…
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => archive(category)}>
                      <Archive className="size-4" /> Arquivar
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>
          ))}
          {items.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nenhuma categoria.</li>
          )}
        </ul>
      </section>
    );
  }

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-2">
        {renderSection('expense', 'Despesas')}
        {renderSection('income', 'Receitas')}
      </div>

      <Dialog open={dialog.mode !== 'closed'} onOpenChange={(open) => !open && setDialog({ mode: 'closed' })}>
        <DialogContent className="sm:max-w-sm">
          {dialog.mode === 'merge' ? (
            <>
              <DialogHeader>
                <DialogTitle>Mesclar &quot;{dialog.category.name}&quot;</DialogTitle>
                <DialogDescription>
                  Todos os lançamentos e regras passam para a categoria escolhida; a original é arquivada.
                  Essa ação não pode ser desfeita.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label>Mesclar em</Label>
                <Select value={mergeTarget ?? undefined} onValueChange={setMergeTarget}>
                  <SelectTrigger><SelectValue placeholder="Escolha a categoria destino" /></SelectTrigger>
                  <SelectContent>
                    {categories
                      .filter((c) => c.kind === dialog.category.kind && !c.archived && c.id !== dialog.category.id)
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDialog({ mode: 'closed' })}>Cancelar</Button>
                <Button variant="destructive" onClick={submit} disabled={pending || !mergeTarget}>
                  {pending ? 'Mesclando…' : 'Mesclar'}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>
                  {dialog.mode === 'edit' ? 'Editar categoria' : 'Nova categoria'}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="cat-name">Nome</Label>
                  <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
                </div>
                <div className="space-y-2">
                  <Label>Cor</Label>
                  <ColorPicker value={color} onChange={setColor} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => setDialog({ mode: 'closed' })}>Cancelar</Button>
                <Button onClick={submit} disabled={pending || !name.trim()}>
                  {pending ? 'Salvando…' : 'Salvar'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
