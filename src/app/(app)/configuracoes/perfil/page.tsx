import type { Metadata } from 'next';
import { requireSession } from '@/features/shared/session';
import { ProfileForm } from '@/features/settings/components/profile-form';

export const metadata: Metadata = { title: 'Perfil' };

export default async function ProfileSettingsPage() {
  const session = await requireSession();
  return <ProfileForm fullName={session.fullName} email={session.email} />;
}
