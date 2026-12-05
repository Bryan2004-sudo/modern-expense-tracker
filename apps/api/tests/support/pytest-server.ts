/**
 * Test-only HTTP servers for the Python black-box suite.
 * This file is outside src/ and is never used by the production server.
 * One server uses the real Firebase-authentication middleware, and the other
 * injects a known test user so Zod validation can be exercised without secrets
 * or a live PostgreSQL database.
 */
import { createServer, type Server } from 'node:http';
import type { RequestHandler } from 'express';
import { createApp } from '../../src/app';

const testUser: RequestHandler = (request, _response, next) => {
  request.authenticatedUser = {
    id: 'd2c91b76-7dda-458e-87bb-e492eeb3e19f',
    email: 'qa-fixture@example.com',
    displayName: 'QA Fixture',
    photoUrl: null,
    baseCurrency: 'PHP',
    createdAt: '2026-08-31T00:00:00.000Z',
  };
  next();
};

function portFromEnv(name: string): number {
  const raw = process.env[name];
  const port = Number(raw);
  if (!raw || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be set to an available TCP port.`);
  }
  return port;
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
}

async function main() {
  const actualAuthServer = createServer(createApp());
  const validationServer = createServer(createApp({ authenticate: testUser }));
  try {
    await listen(actualAuthServer, portFromEnv('QA_AUTH_PORT'));
    await listen(validationServer, portFromEnv('QA_VALIDATION_PORT'));
  } catch (error) {
    actualAuthServer.close();
    validationServer.close();
    throw error;
  }
  console.log('Ledgerly pytest API servers are ready.');
  const close = () => {
    actualAuthServer.close();
    validationServer.close();
  };
  process.once('SIGTERM', close);
  process.once('SIGINT', close);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
