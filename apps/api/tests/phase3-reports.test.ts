import { ReportService } from '../src/modules/reports/report.service';
import { MAX_REPORT_ROWS } from '../src/modules/reports/report.types';
import type {
  ReportTransaction,
  ReportSnapshot,
  ReportRenderer,
} from '../src/modules/reports/report.types';
import { spreadsheetMoney, spreadsheetText } from '../src/modules/reports/report.cells';
const transaction = (patch: Partial<ReportTransaction> = {}): ReportTransaction => ({
  id: 'record-a',
  occurredOn: '2026-09-08',
  type: 'EXPENSE',
  account: 'Cash',
  categoryId: 'category-a',
  category: 'Food',
  amount: '10.0000',
  currencyCode: 'USD',
  baseAmount: '570.0000',
  baseCurrencyCode: 'PHP',
  exchangeRate: '57.000000000000',
  rateDate: '2026-09-08',
  provider: 'TEST',
  destinationAccount: '',
  destinationAmount: '',
  destinationCurrencyCode: '',
  destinationBaseAmount: '',
  destinationExchangeRate: '',
  notes: null,
  ...patch,
});
const owner = { id: 'owner-a', baseCurrency: 'PHP', timeZone: 'Asia/Manila' };
const query = {
  period: 'MONTHLY' as const,
  date: '2026-09-08',
  format: 'XLSX' as const,
  includeNotes: false,
};
describe('complete-period export service', () => {
  it('uses more than a table page and excludes transfers from summary only', async () => {
    const rows = Array.from({ length: 125 }, (_, i) => transaction({ id: `row-${i}` }));
    rows.push(transaction({ id: 'transfer', type: 'TRANSFER' }));
    const list = jest.fn().mockResolvedValue(rows);
    let snapshot: ReportSnapshot | undefined;
    const renderer: ReportRenderer = {
      render: async (value) => {
        snapshot = value;
        return { bytes: Buffer.from('test'), mime: 'test', filename: 'test.xlsx' };
      },
    };
    await new ReportService({ list }, renderer).export(owner, query);
    expect(list).toHaveBeenCalledWith(
      owner.id,
      new Date('2026-09-01T00:00:00Z'),
      new Date('2026-10-01T00:00:00Z'),
      false,
      10001,
    );
    expect(snapshot?.transactions).toHaveLength(126);
    expect(snapshot?.summary.totalExpense).toBe('71250.0000');
    expect(snapshot?.summary.transactionCount).toBe(125);
  });
  it('rejects oversized exports instead of silently truncating', async () => {
    const render = jest.fn();
    const service = new ReportService(
      { list: async () => Array(MAX_REPORT_ROWS + 1).fill(transaction()) },
      { render },
    );
    await expect(service.export(owner, query)).rejects.toMatchObject({ code: 'REPORT_TOO_LARGE' });
    expect(render).not.toHaveBeenCalled();
  });
  it('rejects foreign base snapshots and releases its concurrency slot after failure', async () => {
    const service = new ReportService(
      { list: async () => [transaction({ type: 'TRANSFER', baseCurrencyCode: 'EUR' })] },
      { render: jest.fn() },
    );
    for (let count = 0; count < 2; count += 1)
      await expect(service.export(owner, query)).rejects.toMatchObject({
        code: 'REPORT_SNAPSHOT_INVALID',
      });
  });
  it('keeps formulas as literal text and very large monetary values exact', () => {
    expect(spreadsheetText('=HYPERLINK("https://example.invalid")')).toMatch(/^'/);
    expect(spreadsheetMoney('12.3400')).toBe(12.34);
    expect(spreadsheetMoney('999999999999999.9999')).toBe('999999999999999.9999');
    expect(spreadsheetMoney('-0.0100')).toBe(-0.01);
  });
});
