import { checkExcelExport, excelExportCases } from '../helpers/excel-export-checks';

// Run via tsx as well as Jest: tsx keeps native dynamic import(), while ts-jest
// compiles it to require(). A CommonJS export-shape bug can otherwise hide in tests.
async function main(): Promise<void> {
  for (const testCase of excelExportCases) {
    await checkExcelExport(testCase);
    console.info(`PASS Excel export round-trip: ${testCase}`);
  }
  console.info(`Excel export smoke test: ${excelExportCases.length} checks passed.`);
}
void main().catch((error: unknown) => {
  console.error('Excel export smoke test failed. This test uses synthetic data only.');
  console.error(error);
  process.exitCode = 1;
});
