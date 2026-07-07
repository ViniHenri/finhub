'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ActionResult } from '@/core/types';
import {
  requestPasswordReset,
  signIn,
  signUp,
  updatePassword,
} from '../actions';
import {
  resetRequestSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  type SignInInput,
  type SignUpInput,
} from '../schemas';

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-xs text-destructive">{message}</p>;
}

/** Trata o retorno de uma action: erro vira toast; redirect nunca retorna. */
function handleResult(result: ActionResult<unknown> | void) {
  if (result && !result.ok) toast.error(result.error);
}

export function LoginForm() {
  const [pending, startTransition] = useTransition();
  const form = useForm<SignInInput>({ resolver: zodResolver(signInSchema) });

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((data) => startTransition(async () => handleResult(await signIn(data))))}
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Entrar</h1>
        <p className="text-sm text-muted-foreground">Bem-vindo de volta.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" autoComplete="email" placeholder="voce@exemplo.com" {...form.register('email')} />
        <FieldError message={form.formState.errors.email?.message} />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Senha</Label>
          <Link href="/recuperar-senha" className="text-xs text-muted-foreground hover:text-foreground">
            Esqueceu a senha?
          </Link>
        </div>
        <Input id="password" type="password" autoComplete="current-password" {...form.register('password')} />
        <FieldError message={form.formState.errors.password?.message} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Não tem conta?{' '}
        <Link href="/cadastro" className="font-medium text-foreground hover:underline">
          Criar conta
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const [pending, startTransition] = useTransition();
  const [emailSent, setEmailSent] = useState(false);
  const form = useForm<SignUpInput>({ resolver: zodResolver(signUpSchema) });

  if (emailSent) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Confira seu e-mail</h1>
        <p className="text-sm text-muted-foreground">
          Enviamos um link de confirmação. Depois de confirmar, é só entrar.
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Voltar para o login</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((data) =>
        startTransition(async () => {
          const result = await signUp(data);
          if (result && !result.ok) toast.error(result.error);
          else if (result?.ok && result.data.needsConfirmation) setEmailSent(true);
        }),
      )}
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Criar conta</h1>
        <p className="text-sm text-muted-foreground">Leva menos de um minuto.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="fullName">Nome</Label>
        <Input id="fullName" autoComplete="name" placeholder="Seu nome" {...form.register('fullName')} />
        <FieldError message={form.formState.errors.fullName?.message} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" autoComplete="email" placeholder="voce@exemplo.com" {...form.register('email')} />
        <FieldError message={form.formState.errors.email?.message} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Senha</Label>
        <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
        <FieldError message={form.formState.errors.password?.message} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Criando…' : 'Criar conta'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Já tem conta?{' '}
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}

export function ResetRequestForm() {
  const [pending, startTransition] = useTransition();
  const [sent, setSent] = useState(false);
  const form = useForm<{ email: string }>({ resolver: zodResolver(resetRequestSchema) });

  if (sent) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">E-mail enviado</h1>
        <p className="text-sm text-muted-foreground">
          Se existir uma conta com este e-mail, você receberá o link de redefinição.
        </p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Voltar para o login</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((data) =>
        startTransition(async () => {
          const result = await requestPasswordReset(data);
          if (!result.ok) toast.error(result.error);
          else setSent(true);
        }),
      )}
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Recuperar senha</h1>
        <p className="text-sm text-muted-foreground">Enviaremos um link de redefinição.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" autoComplete="email" {...form.register('email')} />
        <FieldError message={form.formState.errors.email?.message} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Enviando…' : 'Enviar link'}
      </Button>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [pending, startTransition] = useTransition();
  const form = useForm<{ password: string }>({ resolver: zodResolver(updatePasswordSchema) });

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((data) => startTransition(async () => handleResult(await updatePassword(data))))}
    >
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Nova senha</h1>
        <p className="text-sm text-muted-foreground">Defina a nova senha da sua conta.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Nova senha</Label>
        <Input id="password" type="password" autoComplete="new-password" {...form.register('password')} />
        <FieldError message={form.formState.errors.password?.message} />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Salvando…' : 'Salvar e entrar'}
      </Button>
    </form>
  );
}
