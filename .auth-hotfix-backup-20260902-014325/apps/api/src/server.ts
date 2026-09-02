import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app';
import { getEnvironment } from './config/environment';
import { disconnectPrisma } from './infrastructure/database/prisma';

const environment = getEnvironment();
const server = createServer(createApp());

server.listen(environment.PORT, () => {
  console.info(`Expense Tracker API listening on port ${environment.PORT}.`);
});

async function shutdown(signal: string): Promise<void> {
  console.info(`${signal} received. Closing the API server.`);
  server.close(async (error) => {
    await disconnectPrisma();
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
