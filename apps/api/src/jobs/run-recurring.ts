import 'dotenv/config';
import { disconnectPrisma } from '../infrastructure/database/prisma';
import { createCurrencyService } from '../modules/currencies/currency.factory';
import { createRecurringModule } from '../modules/recurring-transactions/recurring.factory';
async function run(): Promise<void> {
  try {
    const { processor } = createRecurringModule(createCurrencyService());
    const result = await processor.run(undefined, 50);
    console.info('Recurring job result:', result);
    if (result.failed > 0) process.exitCode = 1;
  } finally {
    await disconnectPrisma();
  }
}
void run().catch(() => {
  console.error('The recurring job failed. Check database connectivity and API configuration.');
  process.exitCode = 1;
});
