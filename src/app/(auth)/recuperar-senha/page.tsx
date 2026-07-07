import type { Metadata } from 'next';
import { ResetRequestForm } from '@/features/auth/components/auth-forms';

export const metadata: Metadata = { title: 'Recuperar senha' };

export default function ResetPage() {
  return <ResetRequestForm />;
}
