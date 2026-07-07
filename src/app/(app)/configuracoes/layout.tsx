import { PageHeader } from '@/features/shared/components/page-header';
import { SettingsNav } from './settings-nav';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Configurações" />
      <SettingsNav />
      <div className="mt-6">{children}</div>
    </div>
  );
}
