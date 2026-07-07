'use client';

import { Check } from 'lucide-react';
import { PICKER_COLORS } from '@/features/shared/colors';
import { cn } from '@/lib/utils';

export function ColorPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (color: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {PICKER_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Cor ${color}`}
          onClick={() => onChange(color)}
          className={cn(
            'flex size-6 items-center justify-center rounded-full border transition-transform hover:scale-110',
            value === color && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
          )}
          style={{ backgroundColor: color }}
        >
          {value === color && <Check className="size-3 text-white" strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}
