'use client';

import { forwardRef } from 'react';
import { Input } from '@/components/ui/input';

/** Últimos 2 dígitos são sempre os centavos — mesma convenção de apps bancários. */
function maskCurrency(rawValue: string): string {
  const digits = rawValue.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return '';
  const cents = Number(digits);
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

type MoneyInputProps = Omit<React.ComponentProps<typeof Input>, 'onChange' | 'value' | 'type'> & {
  value: string;
  onChange: (event: { target: { value: string } }) => void;
};

/**
 * Input monetário com máscara ao vivo (R$ + milhar/decimal pt-BR), estilo
 * app de banco: digitar "80000" vira "800,00". O valor exposto ao form já
 * sai pronto para `toCents()` no submit — nenhum parsing extra necessário.
 */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(
  function MoneyInput({ value, onChange, ...props }, ref) {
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
          value={value}
          onChange={(e) => onChange({ target: { value: maskCurrency(e.target.value) } })}
        />
      </div>
    );
  },
);
