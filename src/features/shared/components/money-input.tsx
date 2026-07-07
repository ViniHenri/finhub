'use client';

import { forwardRef } from 'react';
import { Input } from '@/components/ui/input';

/**
 * Input monetário: livre durante a digitação, validado no submit via toCents.
 * Mantém string crua no estado do form — formatar enquanto digita atrapalha
 * mais do que ajuda (regra: velocidade de lançamento acima de tudo).
 */
export const MoneyInput = forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(
  function MoneyInput(props, ref) {
    return (
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
          R$
        </span>
        <Input
          ref={ref}
          inputMode="decimal"
          placeholder="0,00"
          className="pl-9 tabular-nums"
          {...props}
        />
      </div>
    );
  },
);
