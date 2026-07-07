import 'server-only';
import { timingSafeEqual } from 'node:crypto';

/**
 * Autentica chamadas máquina-a-máquina (n8n / cron) pelo header
 * X-Webhook-Secret, comparado em tempo constante com CRON_SECRET.
 */
export function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const provided = request.headers.get('x-webhook-secret');
  if (!secret || !provided) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const unauthorized = () => new Response('Unauthorized', { status: 401 });
