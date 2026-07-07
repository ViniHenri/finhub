import type { z } from 'zod';
import type { ActionResult } from '@/core/types';

export function success<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function failure<T = never>(error: string, fieldErrors?: Record<string, string[]>): ActionResult<T> {
  return { ok: false, error, fieldErrors };
}

/** Converte erro do Zod em ActionResult com fieldErrors. */
export function zodFailure<T = never>(error: z.ZodError): ActionResult<T> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return failure('Dados inválidos — revise os campos destacados.', fieldErrors);
}

/** Mensagem segura a partir de erro desconhecido (Supabase/Postgres). */
export function errorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return 'Algo deu errado. Tente novamente.';
}
