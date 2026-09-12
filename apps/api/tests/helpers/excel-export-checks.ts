import assert from 'node:assert/strict';
import { FileReportRenderer } from '../../src/modules/reports/report.renderer';
import type { ReportSnapshot, ReportTransaction } from '../../src/modules/reports/report.types';

/** Synthetic data only. These checks use the REAL encoder and reader, not a mock. */
export const excelExportCases = ['no-notes', 'with-notes', 'empty', 'large-amount'] as const;
export type ExcelExportCase = (typeof excelExportCases)[number];

function sampleReport(testCase: ExcelExportCase): ReportSnapshot {
  const large = testCase === 'large-amount';
  const empty = testCase === 'empty';
  const amount = large ? '999999999999999.9999' : '150.0000';
  const transaction: ReportTransaction = {
    id: 'synthetic-export-test',
    occurredOn: '2026-09-05',
    type: 'EXPENSE',
    account: 'Cash wallet',
    categoryId: 'synthetic-category',
    category: '=1+1',
    amount,
    currencyCode: 'PHP',
    baseAmount: amount,
    baseCurrencyCode: 'PHP',
    exchangeRate: '1.000000000000',
    rateDate: '2026-09-05',
    provider: 'IDENTITY',
    destinationAccount: '',
    destinationAmount: '',
    destinationCurrencyCode: '',
    destinationBaseAmount: '',
    destinationExchangeRate: '',
    // Even if a caller supplies notes, the renderer must honor includeNotes.
    notes: '=SUM(A1:A2)',
  };
  return {
    generatedAt: '2026-09-12T10:00:00.000Z',
    includeNotes: testCase === 'with-notes',
    transactions: empty ? [] : [transaction],
    summary: {
      period: 'MONTHLY',
      from: '2026-09-01',
      to: '2026-09-30',
      timeZone: 'Asia/Manila',
      granularity: 'DAY',
      currencyCode: 'PHP',
      totalIncome: '0.0000',
      totalExpense: empty ? '0.0000' : amount,
      netCashFlow: empty ? '0.0000' : `-${amount}`,
      transactionCount: empty ? 0 : 1,
      categories: empty
        ? []
        : [
            {
              categoryId: 'synthetic-category',
              categoryName: '=1+1',
              amount,
              percentage: 100,
            },
          ],
      trend: [
        {
          key: '2026-09-05',
          income: '0.0000',
          expense: empty ? '0.0000' : amount,
          netCashFlow: empty ? '0.0000' : `-${amount}`,
        },
      ],
    },
  };
}

export async function checkExcelExport(testCase: ExcelExportCase): Promise<void> {
  const snapshot = sampleReport(testCase);
  const file = await new FileReportRenderer().render(snapshot, 'XLSX');
  assert.equal(file.mime, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.equal(file.filename, 'Ledgerly-monthly-2026-09-01-2026-09-30.xlsx');
  assert.ok(file.bytes.length > 1000, 'Expected real workbook bytes, not an error or stub.');
  assert.equal(file.bytes.subarray(0, 2).toString('ascii'), 'PK');

  // The same default-export access works under native import() and CommonJS builds.
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Uint8Array.from(file.bytes).buffer);
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    ['Summary', 'Spending by category', 'Trend', 'Transactions'],
  );
  const summary = workbook.getWorksheet('Summary');
  const ledger = workbook.getWorksheet('Transactions');
  const categories = workbook.getWorksheet('Spending by category');
  assert.ok(summary && ledger && categories, 'Required worksheets must be present.');
  assert.equal(summary.getCell('B5').value, 'PHP');
  assert.equal(summary.getCell('B11').value, snapshot.transactions.length);
  assert.equal(summary.getCell('B12').value, snapshot.includeNotes ? 'Yes' : 'No');
  assert.equal(ledger.rowCount, snapshot.transactions.length + 1);
  assert.equal(ledger.columnCount, snapshot.includeNotes ? 18 : 17);
  assert.equal(ledger.getCell('R1').value, snapshot.includeNotes ? 'Notes' : null);
  if (snapshot.includeNotes) {
    assert.equal(ledger.getCell('R2').value, "'=SUM(A1:A2)");
    assert.equal(ledger.getCell('R2').type, ExcelJS.ValueType.String);
  }
  if (testCase !== 'empty') {
    assert.equal(ledger.getCell('E2').value, "'=1+1");
    assert.equal(categories.getCell('A2').value, "'=1+1");
    assert.equal(ledger.getCell('E2').type, ExcelJS.ValueType.String);
    assert.equal(ledger.getCell('J2').value, '1.000000000000');
    const destinationBaseAmount = ledger.getCell('P2').value;
    assert.ok(destinationBaseAmount === '' || destinationBaseAmount === null);
    const expected = testCase === 'large-amount' ? '999999999999999.9999' : 150;
    assert.equal(summary.getCell('B8').value, expected);
    assert.equal(ledger.getCell('G2').value, expected);
    assert.equal(ledger.getCell('I2').value, expected);
    assert.equal(
      summary.getCell('B9').value,
      testCase === 'large-amount' ? '-999999999999999.9999' : -150,
    );
    assert.ok(summary.getCell('B9').numFmt.includes('[Red]'));
  } else {
    assert.equal(summary.getCell('B8').value, 0);
    assert.equal(summary.getCell('B9').value, 0);
  }
}
