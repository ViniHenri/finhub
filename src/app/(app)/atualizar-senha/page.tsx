import type { Metadata } from 'next';
import { UpdatePasswordForm } from '@/features/auth/components/auth-forms';

export const metadata: Metadata = { title: 'Nova senha' };

export default function UpdatePasswordPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-sm items-center">
      <div className="w-full">
        <UpdatePasswordForm />
      </div>
    </div>
  );
}
