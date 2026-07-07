'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { reopenInvoice } from '../actions';

export function ReopenInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await reopenInvoice(invoiceId);
          if (!result.ok) toast.error(result.error);
          else toast.success('Pagamento desfeito — fatura reaberta.');
        })
      }
    >
      <Undo2 className="size-4" /> Desfazer pagamento
    </Button>
  );
}
