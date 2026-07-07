import { Suspense } from 'react';
import { CommandPalette } from './command-palette';
import { PeriodSelector } from './period-selector';
import { ThemeToggle } from './theme-toggle';
import { UserMenu } from './user-menu';
import { QuickAddButton } from '@/features/transactions/components/quick-add-button';
import type { Session } from '@/features/shared/session';

export function Topbar({ session }: { session: Session }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6">
      <Suspense>
        <PeriodSelector />
      </Suspense>
      <div className="flex-1" />
      <CommandPalette />
      <QuickAddButton members={session.members} />
      <ThemeToggle />
      <UserMenu fullName={session.fullName} email={session.email} avatarUrl={session.avatarUrl} />
    </header>
  );
}
