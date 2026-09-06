import type { UserPreferencesDto, UpdateUserPreferencesInput } from '@expense-tracker/contracts';
import { getPrisma } from '../../infrastructure/database/prisma';
import { AppError } from '../../shared/errors/app-error';
import type { PreferencesRepository } from './preferences.types';
export class PrismaPreferencesRepository implements PreferencesRepository {
  private readonly prisma = getPrisma();
  public async get(userId: string): Promise<UserPreferencesDto | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { baseCurrency: true, timeZone: true },
    });
    return user ? { baseCurrency: user.baseCurrency.trim(), timeZone: user.timeZone } : null;
  }
  public async update(
    userId: string,
    input: UpdateUserPreferencesInput,
  ): Promise<UserPreferencesDto> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'The user profile was not found.');
      if (input.baseCurrency && input.baseCurrency !== user.baseCurrency.trim()) {
        const counts = await Promise.all([
          tx.account.count({ where: { userId } }),
          tx.transaction.count({ where: { userId } }),
          tx.budget.count({ where: { userId } }),
          tx.savingsGoal.count({ where: { userId } }),
          tx.recurringTransaction.count({ where: { userId } }),
        ]);
        if (counts.some((count) => count > 0))
          throw new AppError(
            409,
            'BASE_CURRENCY_LOCKED',
            'Your base currency is locked after financial records exist.',
          );
      }
      const saved = await tx.user.update({
        where: { id: userId },
        data: input,
        select: { baseCurrency: true, timeZone: true },
      });
      return { baseCurrency: saved.baseCurrency.trim(), timeZone: saved.timeZone };
    });
  }
}
