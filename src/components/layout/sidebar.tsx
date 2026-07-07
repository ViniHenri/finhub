'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { NAV_MAIN, NAV_PLANNING, NAV_TOOLS, type NavItem } from './nav-items';

function NavSection({ items, label }: { items: NavItem[]; label?: string }) {
  const pathname = usePathname();
  return (
    <div className="space-y-0.5">
      {label && (
        <p className="px-2 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
          {label}
        </p>
      )}
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors',
              active
                ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
            )}
          >
            <item.icon className="size-4 shrink-0" strokeWidth={active ? 2.2 : 1.8} />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Sidebar({ householdName }: { householdName: string }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r bg-sidebar md:flex">
      <div className="flex items-center gap-2 px-4 py-4">
        <span className="flex size-7 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
          F
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">FinHub</p>
          <p className="truncate text-xs text-muted-foreground leading-tight">{householdName}</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 pb-4">
        <NavSection items={NAV_MAIN} />
        <NavSection items={NAV_PLANNING} label="Planejamento" />
        <NavSection items={NAV_TOOLS} label="Ferramentas" />
      </nav>
      <div className="border-t px-4 py-3">
        <p className="text-[11px] text-muted-foreground">
          <kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">Ctrl K</kbd> para
          buscar e navegar
        </p>
      </div>
    </aside>
  );
}
