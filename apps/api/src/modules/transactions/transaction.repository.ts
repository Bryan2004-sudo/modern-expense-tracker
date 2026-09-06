import type { ListTransactionsQuery, TransactionType } from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import type { Prisma } from '../../generated/prisma/client';
import { getPrisma } from '../../infrastructure/database/prisma';
import { assertWritableFinancialReferences } from '../../shared/database/financial-references';
import { AppError } from '../../shared/errors/app-error';
import type {
  SaveTransactionRecord,
  TransactionRecord,
  TransactionTotalsRecord,
  UpdateTransactionRecord,
} from './transaction.types';

export interface TransactionPageRecord {
  items: TransactionRecord[];
  totalItems: number;
}

export interface TransactionRepository {
  findPage(userId: string, query: ListTransactionsQuery): Promise<TransactionPageRecord>;
  findRecent(userId: string, limit: number): Promise<TransactionRecord[]>;
  findById(userId: string, id: string): Promise<TransactionRecord | null>;
  create(input: SaveTransactionRecord): Promise<TransactionRecord>;
  update(
    userId: string,
    id: string,
    input: UpdateTransactionRecord,
    guard?: { requireUnlinked: boolean },
  ): Promise<TransactionRecord>;
  delete(userId: string, id: string): Promise<void>;
  getTotals(userId: string): Promise<TransactionTotalsRecord>;
}

const transactionInclude = {
  savingsGoalContribution: { select: { savingsGoalId: true } },
  account: { select: { id: true, name: true, type: true, currencyCode: true } },
  destinationAccount: { select: { id: true, name: true, type: true, currencyCode: true } },
  category: { select: { id: true, name: true, type: true } },
} as const;

function toRecord(transaction: {
  savingsGoalContribution?: { savingsGoalId: string } | null;
  id: string;
  userId: string;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  type: TransactionType;
  amount: { toString(): string };
  currencyCode: string;
  baseCurrencyCode: string;
  exchangeRateToBase: { toString(): string };
  baseAmount: { toString(): string };
  exchangeRateEffectiveOn: Date;
  exchangeRateProvider: string;
  destinationAmount: { toString(): string } | null;
  destinationCurrencyCode: string | null;
  destinationExchangeRateToBase: { toString(): string } | null;
  destinationBaseAmount: { toString(): string } | null;
  occurredOn: Date;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  account: TransactionRecord['account'];
  destinationAccount: TransactionRecord['destinationAccount'];
  category: TransactionRecord['category'];
}): TransactionRecord {
  return {
    ...transaction,
    linkedSavingsGoalId: transaction.savingsGoalContribution?.savingsGoalId ?? null,
    amount: transaction.amount.toString(),
    currencyCode: transaction.currencyCode.trim(),
    baseCurrencyCode: transaction.baseCurrencyCode.trim(),
    exchangeRateToBase: transaction.exchangeRateToBase.toString(),
    baseAmount: transaction.baseAmount.toString(),
    destinationAmount: transaction.destinationAmount?.toString() ?? null,
    destinationCurrencyCode: transaction.destinationCurrencyCode?.trim() ?? null,
    destinationExchangeRateToBase: transaction.destinationExchangeRateToBase?.toString() ?? null,
    destinationBaseAmount: transaction.destinationBaseAmount?.toString() ?? null,
    account: {
      ...transaction.account,
      currencyCode: transaction.account.currencyCode.trim(),
    },
    destinationAccount: transaction.destinationAccount
      ? {
          ...transaction.destinationAccount,
          currencyCode: transaction.destinationAccount.currencyCode.trim(),
        }
      : null,
  };
}

function buildOrderBy(query: ListTransactionsQuery): Prisma.TransactionOrderByWithRelationInput {
  switch (query.sortBy) {
    case 'amount':
      return { baseAmount: query.sortDirection };
    case 'createdAt':
      return { createdAt: query.sortDirection };
    case 'occurredOn':
      return { occurredOn: query.sortDirection };
  }
}

export class PrismaTransactionRepository implements TransactionRepository {
  private readonly prisma = getPrisma();

  public async findPage(
    userId: string,
    query: ListTransactionsQuery,
  ): Promise<TransactionPageRecord> {
    const where: Prisma.TransactionWhereInput = {
      userId,
      ...(query.type ? { type: query.type } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.accountId
        ? { OR: [{ accountId: query.accountId }, { destinationAccountId: query.accountId }] }
        : {}),
      ...(query.from || query.to
        ? {
            occurredOn: {
              ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
              ...(query.to ? { lte: new Date(`${query.to}T00:00:00.000Z`) } : {}),
            },
          }
        : {}),
      ...(query.minAmount || query.maxAmount
        ? {
            baseAmount: {
              ...(query.minAmount ? { gte: query.minAmount } : {}),
              ...(query.maxAmount ? { lte: query.maxAmount } : {}),
            },
          }
        : {}),
      ...(query.search ? { notes: { contains: query.search, mode: 'insensitive' as const } } : {}),
    };

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        include: transactionInclude,
        orderBy: [buildOrderBy(query), { id: query.sortDirection }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return { items: items.map(toRecord), totalItems };
  }

  public async findRecent(userId: string, limit: number): Promise<TransactionRecord[]> {
    const transactions = await this.prisma.transaction.findMany({
      where: { userId },
      include: transactionInclude,
      orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    });
    return transactions.map(toRecord);
  }

  public async findById(userId: string, id: string): Promise<TransactionRecord | null> {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
      include: transactionInclude,
    });
    return transaction ? toRecord(transaction) : null;
  }

  public async create(input: SaveTransactionRecord): Promise<TransactionRecord> {
    return this.prisma.$transaction(async (tx) => {
      await assertWritableFinancialReferences(tx, input);
      return toRecord(await tx.transaction.create({ data: input, include: transactionInclude }));
    });
  }

  public async update(
    userId: string,
    id: string,
    input: UpdateTransactionRecord,
    guard?: { requireUnlinked: boolean },
  ): Promise<TransactionRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM transactions WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
      if (
        guard?.requireUnlinked &&
        (await tx.savingsGoalContribution.count({ where: { transactionId: id } })) > 0
      ) {
        throw new AppError(
          409,
          'SAVINGS_LINK_LOCKED',
          'Remove the savings-goal link before changing this transfer.',
        );
      }
      return toRecord(
        await tx.transaction.update({
          where: { id, userId },
          data: input,
          include: transactionInclude,
        }),
      );
    });
  }

  public async delete(userId: string, id: string): Promise<void> {
    await this.prisma.transaction.delete({ where: { id, userId } });
  }

  public async getTotals(userId: string): Promise<TransactionTotalsRecord> {
    const groups = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: { userId, type: { in: ['INCOME', 'EXPENSE'] } },
      _sum: { baseAmount: true },
    });

    let income = new Decimal(0);
    let expense = new Decimal(0);
    for (const group of groups) {
      const amount = new Decimal(group._sum.baseAmount?.toString() ?? '0');
      if (group.type === 'INCOME') income = amount;
      if (group.type === 'EXPENSE') expense = amount;
    }

    return { income: income.toFixed(4), expense: expense.toFixed(4) };
  }
}
