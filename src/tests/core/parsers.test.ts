import { describe, expect, it } from 'vitest';
import { parseCsvStatement, parseStatementDate, splitCsvLine } from '@/core/parsers/csv';
import { parseOfxStatement } from '@/core/parsers/ofx';

describe('splitCsvLine', () => {
  it('respeita aspas e separador', () => {
    expect(splitCsvLine('a;b;"c;d";e', ';')).toEqual(['a', 'b', 'c;d', 'e']);
    expect(splitCsvLine('a,"b ""x"", c",d', ',')).toEqual(['a', 'b "x", c', 'd']);
  });
});

describe('parseStatementDate', () => {
  it('formatos comuns', () => {
    expect(parseStatementDate('2026-07-06')).toBe('2026-07-06');
    expect(parseStatementDate('06/07/2026')).toBe('2026-07-06');
    expect(parseStatementDate('06-07-2026')).toBe('2026-07-06');
    expect(parseStatementDate('lixo')).toBeNull();
  });
});

describe('parseCsvStatement', () => {
  it('extrato estilo Nubank (data, valor, descrição; vírgula)', () => {
    const csv = [
      'Data,Valor,Identificador,Descrição',
      '01/07/2026,-150.50,abc-123,IFOOD *RESTAURANTE',
      '02/07/2026,3000.00,def-456,Transferência recebida',
    ].join('\n');
    const { rows, errors } = parseCsvStatement(csv);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { date: '2026-07-01', description: 'IFOOD *RESTAURANTE', amountCents: 15050, type: 'expense' },
      { date: '2026-07-02', description: 'Transferência recebida', amountCents: 300000, type: 'income' },
    ]);
  });

  it('extrato com ; e valor brasileiro', () => {
    const csv = ['Data;Histórico;Valor', '05/07/2026;PIX MERCADO;-1.234,56'].join('\n');
    const { rows } = parseCsvStatement(csv);
    expect(rows[0]).toEqual({
      date: '2026-07-05',
      description: 'PIX MERCADO',
      amountCents: 123456,
      type: 'expense',
    });
  });

  it('linhas inválidas viram erros, válidas passam', () => {
    const csv = ['Data,Descrição,Valor', 'data-ruim,X,10', '01/07/2026,OK,10,00'].join('\n');
    const { rows, errors } = parseCsvStatement(csv);
    expect(errors).toHaveLength(1);
    expect(rows).toHaveLength(1);
  });

  it('cabeçalho irreconhecível → erro', () => {
    const { rows, errors } = parseCsvStatement('foo,bar\n1,2');
    expect(rows).toEqual([]);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('parseOfxStatement', () => {
  it('OFX SGML de banco BR', () => {
    const ofx = `
OFXHEADER:100
<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20260701120000[-3:BRT]
<TRNAMT>-150.50
<FITID>abc123
<MEMO>COMPRA CARTAO IFOOD
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20260702
<TRNAMT>3000.00
<FITID>def456
<MEMO>TED RECEBIDA
</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const { rows, errors } = parseOfxStatement(ofx);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { date: '2026-07-01', description: 'COMPRA CARTAO IFOOD', amountCents: 15050, type: 'expense' },
      { date: '2026-07-02', description: 'TED RECEBIDA', amountCents: 300000, type: 'income' },
    ]);
  });

  it('arquivo sem transações → erro', () => {
    const { rows, errors } = parseOfxStatement('<OFX></OFX>');
    expect(rows).toEqual([]);
    expect(errors).toHaveLength(1);
  });
});
