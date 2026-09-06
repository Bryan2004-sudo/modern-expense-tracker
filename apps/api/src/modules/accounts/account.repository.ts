import type { AccountType, TransactionType } from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import { getPrisma } from '../../infrastructure/database/prisma';
import type {
  AccountBalanceRecord,
  AccountRecord,
  CreateAccountRecord,
  UpdateAccountRecord,
} from './account.types';

export interface AccountRepository {
  findAllWithBalances(userId: string, includeArchived: boolean): Promise<AccountBalanceRecord[]>;
  findById(userId: string, id: string): Promise<AccountRecord | null>;
  findByNormalizedName(
    userId: string,
    normalizedName: string,
    excludeId?: string,
  ): Promise<AccountRecord | null>;
  findUserBaseCurrency(userId: string): Promise<string | null>;
  create(input: CreateAccountRecord): Promise<AccountRecord>;
  update(userId: string, id: string, input: UpdateAccountRecord): Promise<AccountRecord>;
  countReferences(userId: string, id: string): Promise<number>;
  delete(userId: string, id: string): Promise<void>;
}

function toRecord(account: {
  id: string;
  userId: string;
  name: string;
  normalizedName: string;
  type: AccountType;
  currencyCode: string;
  openingBalance: { toString(): string };
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AccountRecord {
  return {
    ...account,
    currencyCode: account.currencyCode.trim(),
    openingBalance: account.openingBalance.toString(),
  };
}

export class PrismaAccountRepository implements AccountRepository {
  private readonly prisma = getPrisma();

  public async findAllWithBalances(
    userId: string,
    includeArchived: boolean,
  ): Promise<AccountBalanceRecord[]> {
    const [accounts, sourceGroups, destinationGroups] = await Promise.all([
      this.prisma.account.findMany({
        where: { userId, ...(includeArchived ? {} : { isArchived: false }) },
        orderBy: [{ isArchived: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.transaction.groupBy({
        by: ['accountId', 'type'],
        where: { userId },
        _sum: { amount: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['destinationAccountId'],
        where: { userId, type: 'TRANSFER', destinationAccountId: { not: null } },
        _sum: { destinationAmount: true },
      }),
    ]);

    const sourceEffects = new Map<string, Decimal>();
    for (const group of sourceGroups) {
      const amount = new Decimal(group._sum.amount?.toString() ?? '0');
      const sign = (group.type as TransactionType) === 'INCOME' ? 1 : -1;
      const current = sourceEffects.get(group.accountId) ?? new Decimal(0);
      sourceEffects.set(group.accountId, current.plus(amount.times(sign)));
    }

    const destinationEffects = new Map<string, Decimal>();
    for (const group of destinationGroups) {
      if (!group.destinationAccountId) continue;
      destinationEffects.set(
        group.destinationAccountId,
        new Decimal(group._sum.destinationAmount?.toString() ?? '0'),
      );
    }

    return accounts.map((account) => {
      const record = toRecord(account);
      const balance = new Decimal(record.openingBalance)
        .plus(sourceEffects.get(record.id) ?? 0)
        .plus(destinationEffects.get(record.id) ?? 0);
      return { ...record, balance: balance.toFixed(4) };
    });
  }

  public async findById(userId: string, id: string): Promise<AccountRecord | null> {
    const account = await this.prisma.account.findFirst({ where: { id, userId } });
    return account ? toRecord(account) : null;
  }

  public async findByNormalizedName(
    userId: string,
    normalizedName: string,
    excludeId?: string,
  ): Promise<AccountRecord | null> {
    const account = await this.prisma.account.findFirst({
      where: {
        userId,
        normalizedName,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    return account ? toRecord(account) : null;
  }

  public async findUserBaseCurrency(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { baseCurrency: true },
    });
    return user?.baseCurrency.trim() ?? null;
  }

  public async create(input: CreateAccountRecord): Promise<AccountRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId}::uuid FOR SHARE`;
      return toRecord(await tx.account.create({ data: input }));
    });
  }

  public async update(
    userId: string,
    id: string,
    input: UpdateAccountRecord,
  ): Promise<AccountRecord> {
    const account = await this.prisma.account.update({
      where: { id, userId },
      data: input,
    });
    return toRecord(account);
  }

  public async countReferences(userId: string, id: string): Promise<number> {
    const [transactions, recurring, contributions] = await Promise.all([
      this.prisma.transaction.count({
        where: { userId, OR: [{ accountId: id }, { destinationAccountId: id }] },
      }),
      this.prisma.recurringTransaction.count({
        where: { userId, OR: [{ accountId: id }, { destinationAccountId: id }] },
      }),
      this.prisma.savingsGoalContribution.count({
        where: { accountId: id, savingsGoal: { userId } },
      }),
    ]);
    return transactions + recurring + contributions;
  }

  public async delete(userId: string, id: string): Promise<void> {
    await this.prisma.account.delete({ where: { id, userId } });
  }
}
