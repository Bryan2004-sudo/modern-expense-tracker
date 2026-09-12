import type { ReportFile, ReportRenderer, ReportSnapshot } from './report.types';
import { safeReportText, spreadsheetMoney, spreadsheetText } from './report.cells';
export class FileReportRenderer implements ReportRenderer {
  public async render(report: ReportSnapshot, format: 'PDF' | 'XLSX'): Promise<ReportFile> {
    const bytes = format === 'PDF' ? await this.pdf(report) : await this.excel(report);
    return {
      bytes,
      mime:
        format === 'PDF'
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `Ledgerly-${report.summary.period.toLowerCase()}-${report.summary.from}-${report.summary.to}.${format.toLowerCase()}`,
    };
  }
  private async pdf(report: ReportSnapshot): Promise<Buffer> {
    const { default: pdf } = await import('pdfmake');
    const font = (name: string) => require.resolve(`pdfmake/fonts/Roboto/${name}.ttf`);
    const fonts = {
      normal: font('Roboto-Regular'),
      bold: font('Roboto-Medium'),
      italics: font('Roboto-Italic'),
      bolditalics: font('Roboto-MediumItalic'),
    };
    const approved = new Set(Object.values(fonts));
    pdf.addFonts({ Roboto: fonts });
    pdf.setUrlAccessPolicy(() => false);
    pdf.setLocalAccessPolicy((path) => approved.has(path));
    return Buffer.from(await pdf.createPdf(buildPdfDefinition(report)).getBuffer());
  }
  private async excel(report: ReportSnapshot): Promise<Buffer> {
    // ExcelJS is CommonJS: native import() exposes its API on default.
    // tsx preserves import(), unlike tsc's CommonJS output. Use the same
    // reliable import in both runtimes; named Workbook may be undefined.
    const { default: ExcelJS } = await import('exceljs');
    const book = new ExcelJS.Workbook();
    book.creator = 'Ledgerly';
    book.created = new Date(report.generatedAt);
    const summary = book.addWorksheet('Summary');
    summary.columns = [{ width: 32 }, { width: 42 }];
    const s = report.summary;
    summary.addRows([
      ['LEDGERLY / FINANCIAL REPORT', s.period],
      ['From', s.from],
      ['Through', s.to],
      ['Time zone', s.timeZone],
      ['Base currency', s.currencyCode],
      ['Generated at (UTC)', report.generatedAt],
      ['Income', spreadsheetMoney(s.totalIncome)],
      ['Expenses', spreadsheetMoney(s.totalExpense)],
      ['Net cash flow', spreadsheetMoney(s.netCashFlow)],
      ['Income/expense transaction count', s.transactionCount],
      ['All exported ledger rows', report.transactions.length],
      ['Notes included', report.includeNotes ? 'Yes' : 'No'],
      [
        'Calculation basis',
        'Saved historical base amounts; opening balances and transfers excluded from cash flow.',
      ],
      [
        'Precision',
        'Amounts retain four decimals; values beyond Excel numeric precision remain exact text.',
      ],
    ]);
    const categories = book.addWorksheet('Spending by category');
    categories.columns = [{ width: 35 }, { width: 24 }, { width: 15 }];
    categories.addRow(['Category', `Amount (${s.currencyCode})`, '% of expenses']);
    for (const row of s.categories)
      categories.addRow([
        spreadsheetText(row.categoryName),
        spreadsheetMoney(row.amount),
        row.percentage / 100,
      ]);
    categories.getColumn(3).numFmt = '0.00%';
    const trend = book.addWorksheet('Trend');
    trend.columns = [{ width: 18 }, { width: 25 }, { width: 25 }, { width: 25 }];
    trend.addRow([
      'Date / month',
      `Income (${s.currencyCode})`,
      `Expenses (${s.currencyCode})`,
      `Net (${s.currencyCode})`,
    ]);
    for (const row of s.trend)
      trend.addRow([
        row.key,
        spreadsheetMoney(row.income),
        spreadsheetMoney(row.expense),
        spreadsheetMoney(row.netCashFlow),
      ]);
    const ledger = book.addWorksheet('Transactions');
    const headers = [
      'ID',
      'Date',
      'Type',
      'Account',
      'Category',
      'Native currency',
      'Native amount',
      'Base currency',
      'Historical base amount',
      'Rate to base',
      'Rate effective date',
      'Provider',
      'Destination account',
      'Destination currency',
      'Destination amount',
      'Destination base amount',
      'Destination rate',
    ];
    if (report.includeNotes) headers.push('Notes');
    ledger.columns = headers.map((header) => ({
      width:
        header === 'Notes'
          ? 40
          : header === 'ID'
            ? 38
            : header.includes('Account') || header === 'Category'
              ? 26
              : 22,
    }));
    ledger.addRow(headers);
    for (const row of report.transactions) {
      const values: (string | number)[] = [
        row.id,
        row.occurredOn,
        row.type,
        spreadsheetText(row.account),
        spreadsheetText(row.category),
        row.currencyCode,
        spreadsheetMoney(row.amount),
        row.baseCurrencyCode,
        spreadsheetMoney(row.baseAmount),
        row.exchangeRate,
        row.rateDate,
        spreadsheetText(row.provider),
        spreadsheetText(row.destinationAccount),
        row.destinationCurrencyCode,
        spreadsheetMoney(row.destinationAmount),
        spreadsheetMoney(row.destinationBaseAmount),
        row.destinationExchangeRate,
      ];
      if (report.includeNotes) values.push(spreadsheetText(row.notes ?? ''));
      ledger.addRow(values);
    }
    for (const sheet of book.worksheets) {
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      sheet.getRow(1).font = { name: 'Arial', bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
      sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF126B50' } };
      sheet.getRow(1).height = 32;
      sheet.getRow(1).alignment = { vertical: 'middle', wrapText: true };
      sheet.eachRow((row, index) => {
        if (index <= 1) return;
        row.font = { name: 'Arial', size: 10 };
        row.alignment = { vertical: 'top', wrapText: true };
        let lines = 1;
        row.eachCell((cell, column) => {
          const width = Math.max(12, (sheet.getColumn(column).width ?? 22) - 3);
          const value = cell.value === null || cell.value === undefined ? '' : String(cell.value);
          lines = Math.max(
            lines,
            value
              .split('\n')
              .reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / width)), 0),
          );
        });
        row.height = Math.min(300, Math.max(26, lines * 14 + 6));
      });
      sheet.pageSetup = {
        orientation: 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      };
      if (sheet !== summary)
        sheet.autoFilter = {
          from: { row: 1, column: 1 },
          to: { row: sheet.rowCount, column: sheet.columnCount },
        };
    }
    // Style only monetary cells, not counts, rates stored as exact text, or percentages.
    const moneyFormat = '#,##0.0000;[Red]-#,##0.0000;0.0000';
    for (const row of [7, 8, 9]) summary.getCell(row, 2).numFmt = moneyFormat;
    categories.getColumn(2).numFmt = moneyFormat;
    for (const column of [2, 3, 4]) trend.getColumn(column).numFmt = moneyFormat;
    for (const column of [7, 9, 15, 16]) ledger.getColumn(column).numFmt = moneyFormat;
    summary.getRow(13).height = Math.max(50, summary.getRow(13).height);
    summary.getRow(14).height = Math.max(50, summary.getRow(14).height);
    return Buffer.from(await book.xlsx.writeBuffer());
  }
}
// No HTML interpretation, external URLs, or canvas screenshots. Text remains
// searchable and tables repeat their headers across pages.
export function buildPdfDefinition(report: ReportSnapshot): object {
  const s = report.summary;
  const text = safeReportText;
  const money = (value: string) => ({
    text: value,
    alignment: 'right',
    color: value.startsWith('-') ? '#B91C1C' : '#13232C',
  });
  const content: object[] = [
    { text: 'LEDGERLY', color: '#126B50', fontSize: 12, bold: true },
    { text: 'Financial report', fontSize: 24, bold: true, margin: [0, 6, 0, 8] },
    {
      text: `${s.period} | ${s.from} to ${s.to} | ${s.timeZone}`,
      color: '#475569',
      margin: [0, 0, 0, 5],
    },
    {
      text: `Reporting currency: ${s.currencyCode} | Generated: ${report.generatedAt}`,
      fontSize: 9,
      margin: [0, 0, 0, 16],
    },
    {
      table: {
        widths: ['*', '*', '*'],
        body: [
          ['Income', 'Expenses', 'Net cash flow'],
          [money(s.totalIncome), money(s.totalExpense), money(s.netCashFlow)],
        ],
      },
      layout: 'lightHorizontalLines',
    },
    {
      text: 'Historical snapshots; transfers and opening balances excluded from income and expenses. All money is shown to four decimal places. This report is not a live bank statement.',
      fontSize: 9,
      color: '#475569',
      margin: [0, 10, 0, 16],
    },
    { text: 'Spending by category', style: 'section' },
    {
      table: {
        headerRows: 1,
        widths: ['*', 125, 80],
        body: [
          ['Category', `Amount (${s.currencyCode})`, 'Share'],
          ...s.categories.map((row) => [
            text(row.categoryName),
            money(row.amount),
            `${row.percentage}%`,
          ]),
          ...(s.categories.length ? [] : [['No expenses recorded', '0.0000', '—']]),
        ],
      },
      layout: 'lightHorizontalLines',
    },
    { text: 'Income and expense trend', style: 'section' },
    {
      table: {
        headerRows: 1,
        widths: ['*', '*', '*', '*'],
        body: [
          ['Date / month', 'Income', 'Expenses', 'Net'],
          ...s.trend.map((row) => [
            row.key,
            money(row.income),
            money(row.expense),
            money(row.netCashFlow),
          ]),
        ],
      },
      layout: 'lightHorizontalLines',
    },
    {
      text: `Transaction register (${report.transactions.length} rows)`,
      style: 'section',
      pageBreak: 'before',
    },
    {
      text: `Includes transfers for traceability; they are not added to cash-flow totals. Notes: ${report.includeNotes ? 'included' : 'excluded'}.`,
      fontSize: 9,
      margin: [0, 0, 0, 12],
    },
  ];
  if (!report.transactions.length)
    content.push({ text: 'No transactions in the selected period.' });
  for (const row of report.transactions) {
    content.push({
      unbreakable: true,
      margin: [0, 0, 0, 12],
      stack: [
        {
          text: `${row.occurredOn}  |  ${row.type}  |  ${text(row.category || 'Transfer')}`,
          bold: true,
          color: '#126B50',
        },
        { text: `${text(row.account)} — ${row.currencyCode} ${row.amount}`, margin: [0, 3, 0, 2] },
        {
          text: `Historical base: ${row.baseCurrencyCode} ${row.baseAmount} | rate ${row.exchangeRate} | ${row.rateDate} | ${text(row.provider)}`,
          fontSize: 8,
        },
        ...(row.type === 'TRANSFER'
          ? [
              {
                text: `Destination: ${text(row.destinationAccount)} — ${row.destinationCurrencyCode} ${row.destinationAmount} | base ${row.destinationBaseAmount} | rate ${row.destinationExchangeRate}`,
                fontSize: 8,
              },
            ]
          : []),
        ...(report.includeNotes && row.notes
          ? [{ text: text(row.notes), fontSize: 9, margin: [0, 4, 0, 0] }]
          : []),
        { text: `Record: ${row.id}`, fontSize: 7, color: '#64748B', margin: [0, 4, 0, 0] },
      ],
    });
  }
  return {
    pageSize: 'A4',
    pageMargins: [40, 42, 40, 44],
    defaultStyle: { font: 'Roboto', fontSize: 10, color: '#13232C' },
    info: {
      title: 'Ledgerly financial report',
      author: 'Ledgerly',
      subject: `${s.from} to ${s.to}`,
    },
    styles: { section: { fontSize: 14, bold: true, margin: [0, 18, 0, 10] } },
    footer: (page: number, count: number) => ({
      text: `Ledgerly · ${s.currencyCode} · ${page} / ${count}`,
      alignment: 'center',
      fontSize: 8,
      color: '#64748B',
      margin: [0, 12, 0, 0],
    }),
    content,
  };
}
