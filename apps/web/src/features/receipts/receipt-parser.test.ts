import { parseReceipt } from './receipt-parser';
describe('conservative printed receipt parsing', () => {
  it('uses the labelled total, not cash tendered or change', () => {
    const result = parseReceipt(
      'CORNER GROCERY\nDate: 2026-09-08\nSUBTOTAL 600.00\nVAT 50.00\nTOTAL PHP 650.00\nCASH 1000.00\nCHANGE 350.00',
    );
    expect(result.draft.amount).toBe('650.0000');
    expect(result.draft.currencyCode).toBe('PHP');
    expect(result.draft.occurredOn).toBe('2026-09-08');
  });
  it('does not guess an ambiguous date or dollar currency', () => {
    const result = parseReceipt('STORE\n09/02/2026\nTOTAL $12.00');
    expect(result.draft.occurredOn).toBeUndefined();
    expect(result.draft.currencyCode).toBeUndefined();
  });
  it('does not pick the largest of conflicting totals', () =>
    expect(parseReceipt('TOTAL 12.00\nTOTAL 18.00').draft.amount).toBeUndefined());
  it('supports decimal comma but rejects negative/zero totals', () => {
    expect(parseReceipt('TOTAL EUR 1.250,50').draft.amount).toBe('1250.5000');
    for (const value of ['-1.00', '0.00', '(12.00)'])
      expect(parseReceipt(`TOTAL ${value}`).draft.amount).toBeUndefined();
  });
});
