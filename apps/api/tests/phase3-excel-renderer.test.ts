import { checkExcelExport, excelExportCases } from './helpers/excel-export-checks';

// Do not mock ExcelJS here: round-trip the actual XLSX to catch loader/encoder failures.
describe('Excel export using the installed ExcelJS runtime', () => {
  it.each(excelExportCases)(
    'generates and reopens %s',
    async (testCase) => {
      await checkExcelExport(testCase);
    },
    30000,
  );
});
