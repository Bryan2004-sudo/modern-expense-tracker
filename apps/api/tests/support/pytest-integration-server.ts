import { createApp } from '../../src/app';
import { disconnectPrisma } from '../../src/infrastructure/database/prisma';

// No fake identity middleware, no dotenv, and no production services.
if (
  process.env.NODE_ENV !== 'test' ||
  process.env.QA_RUN_INTEGRATION !== '1' ||
  process.env.DATABASE_URL !== 'postgresql://ledgerly_qa:ledgerly_qa@127.0.0.1:5432/ledgerly_qa' ||
  process.env.FIREBASE_PROJECT_ID !== 'demo-ledgerly-qa' ||
  process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099'
) {
  throw new Error('Integration server requires the disposable local QA environment.');
}

const server = createApp().listen(4041, '127.0.0.1');
process.on('SIGTERM', () => {
  server.close(() => void disconnectPrisma());
});
