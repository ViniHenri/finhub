'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toggleTransactionStatus } from '@/features/transactions/actions';

export function MarkPaidButton({ transactionId }: { transactionId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-7 px-2 text-xs"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await toggleTransactionStatus(transactionId);
          if (!result.ok) toast.error(result.error);
          else toast.success('Marcado como pago.');
        })
      }
    >
      <Check className="size-3" /> Pagar
    </Button>
  );
}
