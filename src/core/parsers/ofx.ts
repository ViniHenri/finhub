import type { ParseResult, ParsedStatementRow } from './csv';

/**
 * Parser OFX (SGML e XML) cobrindo o formato exportado pelos bancos BR.
 * Extrai <STMTTRN> com DTPOSTED, TRNAMT e MEMO/NAME.
 */
export function parseOfxStatement(content: string): ParseResult {
  const rows: ParsedStatementRow[] = [];
  const errors: ParseResult['errors'] = [];

  const blocks = content.match(/<STMTTRN>[\s\S]*?(?:<\/STMTTRN>|(?=<STMTTRN>)|$)/gi) ?? [];
  if (blocks.length === 0) {
    return { rows: [], errors: [{ line: 0, message: 'Nenhuma transação <STMTTRN> encontrada no arquivo OFX' }] };
  }

  const tag = (block: string, name: string): string | null => {
    // SGML: <TAG>valor\n | XML: <TAG>valor</TAG>
    const m = block.match(new RegExp(`<${name}>([^<\\r\\n]+)`, 'i'));
    return m ? m[1].trim() : null;
  };

  blocks.forEach((block, i) => {
    const dtposted = tag(block, 'DTPOSTED');
    const trnamt = tag(block, 'TRNAMT');
    const memo = tag(block, 'MEMO') ?? tag(block, 'NAME') ?? 'Lançamento importado';

    const dateMatch = dtposted?.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!dateMatch) {
      errors.push({ line: i + 1, message: `DTPOSTED inválido: "${dtposted ?? ''}"` });
      return;
    }
    // TRNAMT usa ponto decimal (padrão OFX); alguns bancos mandam vírgula
    const normalized = (trnamt ?? '').replace(',', '.');
    const value = Number.parseFloat(normalized);
    if (!Number.isFinite(value)) {
      errors.push({ line: i + 1, message: `TRNAMT inválido: "${trnamt ?? ''}"` });
      return;
    }
    const cents = Math.round(Math.abs(value) * 100);
    if (cents === 0) return;

    rows.push({
      date: `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`,
      description: memo,
      amountCents: cents,
      type: value < 0 ? 'expense' : 'income',
    });
  });

  return { rows, errors };
}
