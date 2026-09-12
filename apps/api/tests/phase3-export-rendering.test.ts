import { Workbook } from 'exceljs';
import { FileReportRenderer, buildPdfDefinition } from '../src/modules/reports/report.renderer';
import type { ReportSnapshot } from '../src/modules/reports/report.types';
const snapshot: ReportSnapshot = {
  generatedAt: '2026-09-08T00:00:00Z',
  includeNotes: false,
  transactions: [],
  summary: {
    period: 'MONTHLY',
    from: '2026-09-01',
    to: '2026-09-30',
    granularity: 'DAY',
    timeZone: 'Asia/Manila',
    currencyCode: 'PHP',
    totalIncome: '100.0000',
    totalExpense: '150.0000',
    netCashFlow: '-50.0000',
    transactionCount: 0,
    categories: [
      { categoryId: 'a', categoryName: '=literal category', amount: '150.0000', percentage: 100 },
    ],
    trend: [
      { key: '2026-09-08', income: '100.0000', expense: '150.0000', netCashFlow: '-50.0000' },
    ],
  },
};
describe('actual report encoders', () => {
  it('creates a real PDF buffer without HTML or external files', async () => {
    const file = await new FileReportRenderer().render(snapshot, 'PDF');
    expect(file.bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(file.mime).toBe('application/pdf');
    expect(file.filename).toMatch(/^Ledgerly-monthly-2026-09-01-2026-09-30\.pdf$/);
    expect(buildPdfDefinition(snapshot)).toHaveProperty('pageSize', 'A4');
  }, 20000);
  it('creates a real xlsx with correct numeric cells and literal user strings', async () => {
    const file = await new FileReportRenderer().render(snapshot, 'XLSX');
    const workbook = new Workbook();
    await workbook.xlsx.load(Uint8Array.from(file.bytes).buffer);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      'Summary',
      'Spending by category',
      'Trend',
      'Transactions',
    ]);
    expect(workbook.getWorksheet('Summary')?.getCell('B9').value).toBe(-50);
    expect(workbook.getWorksheet('Spending by category')?.getCell('A2').value).toBe(
      "'=literal category",
    );
    expect(workbook.getWorksheet('Transactions')?.rowCount).toBe(1);
  });
});
