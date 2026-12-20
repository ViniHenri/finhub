'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/configuracoes/perfil', label: 'Perfil' },
  { href: '/configuracoes/familia', label: 'Família' },
  { href: '/configuracoes/categorias', label: 'Categorias' },
  { href: '/configuracoes/regras', label: 'Regras' },
  { href: '/configuracoes/integracoes', label: 'Integrações' },
  { href: '/configuracoes/dados', label: 'Dados' },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto border-b">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={cn(
            '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors',
            pathname.startsWith(tab.href)
              ? 'border-primary font-medium text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
