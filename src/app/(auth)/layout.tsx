import Link from 'next/link';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,44%)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground text-sm font-bold">
            F
          </span>
          FinHub
        </Link>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-xs text-muted-foreground">
          Seus dados são protegidos por criptografia e isolamento por família (RLS).
        </p>
      </div>

      {/* Painel de marca: tipografia como protagonista, sem ilustração genérica */}
      <div className="relative hidden overflow-hidden bg-[oklch(0.21_0.04_160)] lg:flex lg:flex-col lg:justify-end lg:p-12">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(oklch(1 0 0) 1px, transparent 1px), linear-gradient(90deg, oklch(1 0 0) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
          }}
        />
        <blockquote className="relative space-y-4">
          <p className="text-4xl font-semibold leading-tight tracking-tight text-[oklch(0.96_0.01_160)]">
            Clareza sobre
            <br />
            cada centavo.
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-[oklch(0.75_0.03_160)]">
            Contas, cartões, orçamentos e metas da sua família em um só lugar — com uma IA que
            entende os seus gastos.
          </p>
        </blockquote>
      </div>
    </div>
  );
}
