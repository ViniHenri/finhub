import type { Cents, ISODate } from './types';
import { normalizeDescription } from './categorization';

/**
 * Hash determinístico de deduplicação de importação (FNV-1a 64 bits).
 * Não é criptográfico — só precisa ser estável e barato. A unicidade real
 * é garantida pelo índice único (household_id, import_hash) no banco.
 */
export function importHash(date: ISODate, amountCents: Cents, description: string, sourceId: string): string {
  const key = `${date}|${amountCents}|${normalizeDescription(description)}|${sourceId}`;
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < key.length; i++) {
    hash ^= BigInt(key.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}
