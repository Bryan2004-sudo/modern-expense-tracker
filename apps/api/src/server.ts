import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { config as loadDotEnv } from 'dotenv';
import { createApp } from './app';
import { createCurrencyService } from './modules/currencies/currency.factory';
import { createRecurringModule } from './modules/recurring-transactions/recurring.factory';
import { startRecurringWorker } from './jobs/recurring.worker';
import type { RecurringWorker } from './jobs/recurring.worker';
import { getEnvironment } from './config/environment';
import { disconnectPrisma } from './infrastructure/database/prisma';

// Load apps/api/.env no matter whether the API is started from the monorepo
// root, VS Code, or the apps/api directory. In both source and dist builds,
// ../.env resolves to apps/api/.env.
loadDotEnv({ path: resolve(__dirname, '../.env') });

const environment = getEnvironment();
const currencyService = createCurrencyService();
const recurring = createRecurringModule(currencyService);
const server = createServer(createApp({ currencyService, recurring }));
let worker: RecurringWorker | undefined;

server.listen(environment.PORT, () => {
  console.info(`Expense Tracker API listening on port ${environment.PORT}.`);
  if (environment.RECURRING_WORKER_ENABLED && environment.NODE_ENV !== 'test') {
    worker = startRecurringWorker(
      recurring.processor,
      environment.RECURRING_POLL_INTERVAL_MS,
      (result) => {
        if (result.processed > 0) console.info('Recurring transactions:', result);
      },
      () =>
        console.error(
          'Recurring worker could not finish a batch. It will retry; check database connectivity.',
        ),
    );
    console.info('Recurring transaction worker enabled.');
  }
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`${signal} received. Closing the API server.`);
  server.close(async (error) => {
    await worker?.stop();
    await disconnectPrisma();
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
