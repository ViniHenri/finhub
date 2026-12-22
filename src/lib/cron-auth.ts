import 'server-only';
import { timingSafeEqual } from 'node:crypto';

function matchesSecret(request: Request, secret: string | undefined): boolean {
  const provided = request.headers.get('x-webhook-secret');
  if (!secret || !provided) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Autentica chamadas máquina-a-máquina (n8n / cron) pelo header
 * X-Webhook-Secret, comparado em tempo constante com CRON_SECRET.
 */
export function isAuthorizedCron(request: Request): boolean {
  return matchesSecret(request, process.env.CRON_SECRET);
}

/**
 * Autentica o Atalho do iPhone. Usa um secret próprio (SHORTCUT_SECRET) para
 * que um celular perdido não exponha os jobs de cron; pode ser trocado sozinho.
 */
export function isAuthorizedShortcut(request: Request): boolean {
  return matchesSecret(request, process.env.SHORTCUT_SECRET);
}

export const unauthorized = () => new Response('Unauthorized', { status: 401 });
