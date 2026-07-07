import type { Metadata } from 'next';
import { requireSession } from '@/features/shared/session';
import { HouseholdManager } from '@/features/settings/components/household-manager';

export const metadata: Metadata = { title: 'Família' };

export default async function HouseholdSettingsPage() {
  const session = await requireSession();
  return (
    <HouseholdManager
      householdName={session.householdName}
      members={session.members}
      currentUserId={session.userId}
    />
  );
}
