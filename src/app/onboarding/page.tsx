import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireSession } from '@/features/shared/session';
import { OnboardingFlow } from '@/features/onboarding/components/onboarding-flow';

export const metadata: Metadata = { title: 'Boas-vindas' };

export default async function OnboardingPage() {
  const session = await requireSession();
  const supabase = await createClient();

  // Já tem conta cadastrada → onboarding não faz sentido
  const { count } = await supabase
    .from('accounts')
    .select('id', { count: 'exact', head: true })
    .eq('household_id', session.householdId);
  if ((count ?? 0) > 0) redirect('/dashboard');

  const { data: institutions } = await supabase
    .from('institutions')
    .select('id, slug, name, color, logo_url')
    .order('name');

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-12">
      <OnboardingFlow
        suggestedName={session.householdName}
        institutions={(institutions ?? []).map((i) => ({
          id: i.id,
          slug: i.slug,
          name: i.name,
          color: i.color,
          logoUrl: i.logo_url,
        }))}
      />
    </main>
  );
}
