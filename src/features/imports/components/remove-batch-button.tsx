'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { removeImportBatch } from '../actions';

export function RemoveBatchButton({
  batchId,
  fileName,
  imported,
}: {
  batchId: string;
  fileName: string;
  /** quantos lançamentos esse lote gerou (0 se foi só descartado/em revisão) */
  imported: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await removeImportBatch(batchId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.data.removed > 0
          ? `Importação removida — ${result.data.removed} lançamento(s) apagado(s).`
          : 'Importação removida do histórico.',
      );
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Remover importação">
          <Trash2 className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Remover importação?</DialogTitle>
          <DialogDescription>
            {imported > 0 ? (
              <>
                Isso apaga <strong>{imported} lançamento(s)</strong> que entraram por{' '}
                <span className="font-medium">{fileName}</span>. Não afeta lançamentos criados à mão
                nem outras importações. Não dá para desfazer.
              </>
            ) : (
              <>Remove <span className="font-medium">{fileName}</span> do histórico.</>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? 'Removendo…' : 'Remover'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
