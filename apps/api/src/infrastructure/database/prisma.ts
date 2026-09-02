import { PrismaPg } from '@prisma/adapter-pg';
import { getEnvironment } from '../../config/environment';
import { PrismaClient } from '../../generated/prisma/client';

let prismaClient: PrismaClient | undefined;

export function getPrisma(): PrismaClient {
  if (!prismaClient) {
    const environment = getEnvironment();
    const adapter = new PrismaPg({ connectionString: environment.DATABASE_URL });

    prismaClient = new PrismaClient({
      adapter,
      log: environment.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  return prismaClient;
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaClient) {
    await prismaClient.$disconnect();
    prismaClient = undefined;
  }
}
