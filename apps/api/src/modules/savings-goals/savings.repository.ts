import type {
  EligibleSavingsTransferDto,
  PageDto,
  SavingsHistoryQuery,
} from '@expense-tracker/contracts';
import type { Prisma } from '../../generated/prisma/client';
import { getPrisma } from '../../infrastructure/database/prisma';
import { AppError } from '../../shared/errors/app-error';
import type {
  ContributionRecord,
  ContributionSave,
  GoalCreate,
  GoalRecord,
  GoalUpdate,
  SavingsRepository,
  SavingsTransferRecord,
} from './savings.types';

type DatabaseGoal = Prisma.SavingsGoalGetPayload<Record<string, never>>;
type DatabaseContribution = Prisma.SavingsGoalContributionGetPayload<Record<string, never>>;
const transferInclude = { savingsGoalContribution: { select: { savingsGoalId: true } } } as const;
type DatabaseTransfer = Prisma.TransactionGetPayload<{ include: typeof transferInclude }>;
function goalRecord(row: DatabaseGoal, total: string, count: number): GoalRecord {
  return {
    ...row,
    targetAmount: row.targetAmount.toFixed(4),
    currencyCode: row.currencyCode.trim(),
    currentAmount: total,
    contributionCount: count,
  };
}
function contributionRecord(row: DatabaseContribution): ContributionRecord {
  return {
    ...row,
    sourceAmount: row.sourceAmount.toFixed(4),
    sourceCurrencyCode: row.sourceCurrencyCode.trim(),
    amount: row.amount.toFixed(4),
    exchangeRateToGoal: row.exchangeRateToGoal.toFixed(12),
  };
}
function transferRecord(row: DatabaseTransfer): SavingsTransferRecord {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    destinationAccountId: row.destinationAccountId,
    destinationAmount: row.destinationAmount?.toFixed(4) ?? null,
    destinationCurrencyCode: row.destinationCurrencyCode?.trim() ?? null,
    destinationBaseAmount: row.destinationBaseAmount?.toFixed(4) ?? null,
    destinationExchangeRateToBase: row.destinationExchangeRateToBase?.toFixed(12) ?? null,
    baseCurrencyCode: row.baseCurrencyCode.trim(),
    occurredOn: row.occurredOn,
    exchangeRateEffectiveOn: row.exchangeRateEffectiveOn,
    exchangeRateProvider: row.exchangeRateProvider,
    updatedAt: row.updatedAt,
    linkedGoalId: row.savingsGoalContribution?.savingsGoalId ?? null,
  };
}
function pagination(query: SavingsHistoryQuery, totalItems: number) {
  return { ...query, totalItems, totalPages: Math.ceil(totalItems / query.pageSize) };
}
export class PrismaSavingsRepository implements SavingsRepository {
  private readonly prisma = getPrisma();
  public async list(userId: string, includeArchived: boolean): Promise<GoalRecord[]> {
    return this.prisma.$transaction(
      async (tx) => {
        const goals = await tx.savingsGoal.findMany({
          where: { userId, ...(includeArchived ? {} : { isArchived: false }) },
          orderBy: [{ isArchived: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
        });
        const totals = await tx.savingsGoalContribution.groupBy({
          by: ['savingsGoalId'],
          where: { savingsGoal: { userId } },
          _sum: { amount: true },
          _count: { _all: true },
        });
        const byId = new Map<string, { amount: string; count: number }>(
          totals.map((total) => [
            total.savingsGoalId,
            { amount: total._sum.amount?.toFixed(4) ?? '0.0000', count: total._count._all },
          ]),
        );
        return goals.map((goal) =>
          goalRecord(goal, byId.get(goal.id)?.amount ?? '0.0000', byId.get(goal.id)?.count ?? 0),
        );
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  public async find(userId: string, id: string): Promise<GoalRecord | null> {
    return this.prisma.$transaction(
      async (tx) => {
        const goal = await tx.savingsGoal.findFirst({ where: { id, userId } });
        if (!goal) return null;
        const total = await tx.savingsGoalContribution.aggregate({
          where: { savingsGoalId: id, savingsGoal: { userId } },
          _sum: { amount: true },
          _count: { _all: true },
        });
        return goalRecord(goal, total._sum.amount?.toFixed(4) ?? '0.0000', total._count._all);
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  public async create(userId: string, input: GoalCreate): Promise<GoalRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR SHARE`;
      const goal = await tx.savingsGoal.create({ data: { ...input, userId } });
      return goalRecord(goal, '0.0000', 0);
    });
  }
  public async update(userId: string, id: string, input: GoalUpdate): Promise<GoalRecord> {
    await this.prisma.savingsGoal.update({ where: { id, userId }, data: input });
    const record = await this.find(userId, id);
    if (!record) throw new AppError(404, 'SAVINGS_GOAL_NOT_FOUND', 'The goal was not found.');
    return record;
  }
  public async history(
    userId: string,
    goalId: string,
    query: SavingsHistoryQuery,
  ): Promise<PageDto<ContributionRecord>> {
    const where = { savingsGoalId: goalId, savingsGoal: { userId } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.savingsGoalContribution.findMany({
        where,
        orderBy: [{ contributedOn: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.savingsGoalContribution.count({ where }),
    ]);
    return { items: rows.map(contributionRecord), meta: pagination(query, total) };
  }
  public async eligibleTransfers(
    userId: string,
    query: SavingsHistoryQuery,
  ): Promise<PageDto<EligibleSavingsTransferDto>> {
    const where = { userId, type: 'TRANSFER' as const, savingsGoalContribution: null };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.transaction.findMany({
        where,
        include: {
          account: { select: { name: true } },
          destinationAccount: { select: { name: true } },
        },
        orderBy: [{ occurredOn: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return {
      items: rows.flatMap((row) =>
        row.destinationAccount && row.destinationAmount && row.destinationCurrencyCode
          ? [
              {
                id: row.id,
                accountName: row.account.name,
                destinationAccountName: row.destinationAccount.name,
                destinationAmount: row.destinationAmount.toFixed(4),
                destinationCurrencyCode: row.destinationCurrencyCode.trim(),
                occurredOn: row.occurredOn.toISOString().slice(0, 10),
              },
            ]
          : [],
      ),
      meta: pagination(query, total),
    };
  }
  public async findTransfer(userId: string, id: string): Promise<SavingsTransferRecord | null> {
    const row = await this.prisma.transaction.findFirst({
      where: { id, userId },
      include: transferInclude,
    });
    return row ? transferRecord(row) : null;
  }
  public async addContribution(
    userId: string,
    input: ContributionSave,
    expectedTransfer?: SavingsTransferRecord,
  ): Promise<ContributionRecord> {
    return this.prisma.$transaction(
      async (tx) => {
        // Consistent lock order: transaction -> goal -> account. Transaction edits
        // also take this transaction row lock before checking the savings link.
        if (input.transactionId) {
          const found = await tx.$queryRaw<
            Array<{ id: string }>
          >`SELECT id FROM transactions WHERE id = ${input.transactionId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
          if (!found.length || !expectedTransfer)
            throw new AppError(
              404,
              'TRANSACTION_NOT_FOUND',
              'The selected transfer was not found.',
            );
          const row = await tx.transaction.findFirst({
            where: { id: input.transactionId, userId },
            include: transferInclude,
          });
          if (!row)
            throw new AppError(404, 'TRANSACTION_NOT_FOUND', 'The transfer no longer exists.');
          const current = transferRecord(row);
          if (current.linkedGoalId)
            throw new AppError(
              409,
              'TRANSFER_ALREADY_ALLOCATED',
              'This transfer is already allocated to a goal.',
            );
          if (JSON.stringify(current) !== JSON.stringify(expectedTransfer))
            throw new AppError(
              409,
              'TRANSFER_CHANGED',
              'The transfer changed while saving. Select it again.',
            );
        }
        const goals = await tx.$queryRaw<
          Array<{ id: string; is_archived: boolean }>
        >`SELECT id, is_archived FROM savings_goals WHERE id = ${input.savingsGoalId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
        if (!goals[0]) throw new AppError(404, 'SAVINGS_GOAL_NOT_FOUND', 'The goal was not found.');
        if (goals[0].is_archived)
          throw new AppError(409, 'GOAL_ARCHIVED', 'Restore the goal before adding contributions.');
        if (input.accountId) {
          const accounts = await tx.$queryRaw<
            Array<{ currency_code: string; is_archived: boolean }>
          >`SELECT currency_code, is_archived FROM accounts WHERE id = ${input.accountId}::uuid AND user_id = ${userId}::uuid FOR SHARE`;
          if (!accounts[0])
            throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'The account was not found.');
          if (accounts[0].currency_code.trim() !== input.sourceCurrencyCode)
            throw new AppError(
              409,
              'CONTRIBUTION_CURRENCY_MISMATCH',
              'The source currency does not match the account.',
            );
          if (!input.transactionId && accounts[0].is_archived)
            throw new AppError(409, 'ACCOUNT_ARCHIVED', 'The source account is archived.');
        }
        return contributionRecord(await tx.savingsGoalContribution.create({ data: input }));
      },
      { timeout: 10_000 },
    );
  }
  public async removeContribution(userId: string, goalId: string, id: string): Promise<boolean> {
    const deleted = await this.prisma.savingsGoalContribution.deleteMany({
      where: { id, savingsGoalId: goalId, savingsGoal: { userId } },
    });
    return deleted.count === 1;
  }
}
