import { redirect } from 'next/navigation';

// O proxy já redireciona / conforme a sessão; fallback defensivo.
export default function RootPage() {
  redirect('/dashboard');
}
