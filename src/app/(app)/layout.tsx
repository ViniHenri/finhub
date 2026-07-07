import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { MobileNav } from '@/components/layout/mobile-nav';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();

  // Sem nenhuma conta → onboarding primeiro
  const supabase = await createClient();
  const { count } = await supabase
    .from('accounts')
    .select('id', { count: 'exact', head: true })
    .eq('household_id', session.householdId);
  if ((count ?? 0) === 0) redirect('/onboarding');

  return (
    <div className="flex min-h-dvh w-full">
      <Sidebar householdName={session.householdName} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar session={session} />
        <main className="flex-1 px-4 pb-20 pt-6 sm:px-6 md:pb-8">{children}</main>
      </div>
      <MobileNav />
    </div>
  );
}
