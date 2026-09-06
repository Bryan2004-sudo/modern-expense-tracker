import type {
  ListRecurringTransactionsQuery,
  PageDto,
  RecurringOccurrenceDto,
  RecurringOccurrencesQuery,
} from '@expense-tracker/contracts';
import type { Prisma } from '../../generated/prisma/client';
import { getPrisma } from '../../infrastructure/database/prisma';
import { assertWritableFinancialReferences } from '../../shared/database/financial-references';
import { AppError } from '../../shared/errors/app-error';
import type { SaveTransactionRecord } from '../transactions/transaction.types';
import { activeAfterNext, recurrenceRevision, terminalOccurrenceStatuses } from './recurring.types';
import type { RecurringRecord, RecurringRepository, RecurringSave } from './recurring.types';

const include = {
  account: { select: { name: true, currencyCode: true } },
  destinationAccount: { select: { name: true } },
  category: { select: { name: true } },
  occurrences: {
    where: { status: 'FAILED' as const },
    orderBy: { scheduledFor: 'desc' as const },
    take: 1,
    select: { failureMessage: true },
  },
} as const;
type DatabaseRecurring = Prisma.RecurringTransactionGetPayload<{ include: typeof include }>;
function toRecord(record: DatabaseRecurring): RecurringRecord {
  const { account, destinationAccount, category, occurrences, ...data } = record;
  return {
    ...data,
    amount: data.amount.toFixed(4),
    currencyCode: account.currencyCode.trim(),
    accountName: account.name,
    destinationAccountName: destinationAccount?.name ?? null,
    categoryName: category?.name ?? null,
    lastFailure: occurrences[0]?.failureMessage ?? null,
  };
}
function meta(page: number, pageSize: number, totalItems: number) {
  return { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) };
}

export class PrismaRecurringRepository implements RecurringRepository {
  private readonly prisma = getPrisma();
  public async list(
    userId: string,
    query: ListRecurringTransactionsQuery,
  ): Promise<PageDto<RecurringRecord>> {
    const where = { userId, ...(query.status ? { status: query.status } : {}) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.recurringTransaction.findMany({
        where,
        include,
        orderBy: [{ nextRunAt: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.recurringTransaction.count({ where }),
    ]);
    return { items: rows.map(toRecord), meta: meta(query.page, query.pageSize, total) };
  }
  public async find(userId: string, id: string): Promise<RecurringRecord | null> {
    const row = await this.prisma.recurringTransaction.findFirst({
      where: { id, userId },
      include,
    });
    return row ? toRecord(row) : null;
  }
  public async create(userId: string, input: RecurringSave): Promise<RecurringRecord> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR SHARE`;
      await assertWritableFinancialReferences(tx, { ...input, userId });
      return toRecord(
        await tx.recurringTransaction.create({ data: { ...input, userId }, include }),
      );
    });
  }
  private async lock(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ): Promise<RecurringRecord | null> {
    const rows = await tx.$queryRaw<
      Array<{ id: string }>
    >`SELECT id FROM recurring_transactions WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
    if (rows.length === 0) return null;
    const current = await tx.recurringTransaction.findFirst({ where: { id, userId }, include });
    return current ? toRecord(current) : null;
  }
  public async update(
    expected: RecurringRecord,
    input: Partial<RecurringSave>,
  ): Promise<RecurringRecord> {
    return this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, expected.userId, expected.id);
      if (!current || recurrenceRevision(current) !== recurrenceRevision(expected))
        throw new AppError(
          409,
          'SCHEDULE_CHANGED',
          'The schedule was processed or edited. Reload it and retry.',
        );
      if (input.accountId || input.categoryId || input.destinationAccountId || input.type)
        await assertWritableFinancialReferences(tx, { ...current, ...input });
      return toRecord(
        await tx.recurringTransaction.update({
          where: { id: expected.id, userId: expected.userId },
          data: input,
          include,
        }),
      );
    });
  }
  public async lastProcessedDate(userId: string, id: string): Promise<string | null> {
    const last = await this.prisma.recurringTransactionOccurrence.findFirst({
      where: {
        recurringTransactionId: id,
        recurringTransaction: { userId },
        status: { in: [...terminalOccurrenceStatuses] },
      },
      orderBy: { scheduledFor: 'desc' },
      select: { scheduledFor: true },
    });
    return last?.scheduledFor.toISOString().slice(0, 10) ?? null;
  }
  public async occurrences(
    userId: string,
    id: string,
    query: RecurringOccurrencesQuery,
  ): Promise<PageDto<RecurringOccurrenceDto>> {
    const where = { recurringTransactionId: id, recurringTransaction: { userId } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.recurringTransactionOccurrence.findMany({
        where,
        orderBy: [{ scheduledFor: 'desc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.recurringTransactionOccurrence.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        ...row,
        scheduledFor: row.scheduledFor.toISOString().slice(0, 10),
        processedAt: row.processedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      meta: meta(query.page, query.pageSize, total),
    };
  }
  public async findDue(
    now: Date,
    userId: string | undefined,
    exclude: string[],
    limit: number,
  ): Promise<RecurringRecord[]> {
    const rows = await this.prisma.recurringTransaction.findMany({
      where: {
        status: 'ACTIVE',
        nextRunAt: { lte: now },
        ...(userId ? { userId } : {}),
        ...(exclude.length ? { id: { notIn: exclude } } : {}),
      },
      include,
      orderBy: [{ nextRunAt: 'asc' }, { id: 'asc' }],
      take: Math.min(limit, 100),
    });
    return rows.map(toRecord);
  }
  public async commitOccurrence(
    expected: RecurringRecord,
    scheduledFor: string,
    input: SaveTransactionRecord,
    nextRunAt: Date | null,
  ): Promise<'generated' | 'skipped'> {
    return this.prisma.$transaction(
      async (tx) => {
        // Transaction-scoped advisory locks are released on commit/rollback,
        // including a process crash. Never use a pooled session-level lock here.
        const [lock] = await tx.$queryRaw<
          Array<{ acquired: boolean }>
        >`SELECT pg_try_advisory_xact_lock(hashtext(${`recurring:${expected.id}`})) AS acquired`;
        if (!lock?.acquired) return 'skipped';
        const current = await this.lock(tx, expected.userId, expected.id);
        if (
          !current ||
          current.status !== 'ACTIVE' ||
          recurrenceRevision(current) !== recurrenceRevision(expected)
        )
          return 'skipped';
        const date = new Date(`${scheduledFor}T00:00:00.000Z`);
        const key = {
          recurringTransactionId_scheduledFor: {
            recurringTransactionId: expected.id,
            scheduledFor: date,
          },
        };
        const occurrence = await tx.recurringTransactionOccurrence.findUnique({ where: key });
        if (occurrence && (occurrence.status === 'GENERATED' || occurrence.status === 'SKIPPED')) {
          // Keep tombstones even when the generated transaction was deleted.
          await tx.recurringTransaction.update({
            where: { id: expected.id },
            data: { status: activeAfterNext(nextRunAt), nextRunAt: nextRunAt ?? current.nextRunAt },
          });
          return 'skipped';
        }
        if (input.userId !== expected.userId)
          throw new AppError(
            409,
            'GENERATION_OWNER_MISMATCH',
            'The prepared transaction has a different owner.',
          );
        await assertWritableFinancialReferences(tx, input);
        const generated = await tx.transaction.create({ data: input, select: { id: true } });
        await tx.recurringTransactionOccurrence.upsert({
          where: key,
          create: {
            recurringTransactionId: expected.id,
            scheduledFor: date,
            transactionId: generated.id,
            status: 'GENERATED',
            attemptCount: 1,
            processedAt: new Date(),
          },
          update: {
            transactionId: generated.id,
            status: 'GENERATED',
            attemptCount: { increment: 1 },
            failureCode: null,
            failureMessage: null,
            processedAt: new Date(),
          },
        });
        await tx.recurringTransaction.update({
          where: { id: expected.id, userId: expected.userId },
          data: { nextRunAt: nextRunAt ?? current.nextRunAt, status: activeAfterNext(nextRunAt) },
        });
        return 'generated';
      },
      { timeout: 10_000, maxWait: 5_000 },
    );
  }
  public async recordFailure(
    expected: RecurringRecord,
    scheduledFor: string,
    code: string,
    message: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.lock(tx, expected.userId, expected.id);
      if (
        !current ||
        current.status !== 'ACTIVE' ||
        recurrenceRevision(current) !== recurrenceRevision(expected)
      )
        return;
      const date = new Date(`${scheduledFor}T00:00:00.000Z`);
      const where = {
        recurringTransactionId_scheduledFor: {
          recurringTransactionId: expected.id,
          scheduledFor: date,
        },
      };
      const occurrence = await tx.recurringTransactionOccurrence.findUnique({ where });
      if (occurrence?.status === 'GENERATED' || occurrence?.status === 'SKIPPED') return;
      await tx.recurringTransactionOccurrence.upsert({
        where,
        create: {
          recurringTransactionId: expected.id,
          scheduledFor: date,
          status: 'FAILED',
          attemptCount: 1,
          failureCode: code.slice(0, 80),
          failureMessage: message.slice(0, 500),
        },
        update: {
          status: 'FAILED',
          attemptCount: { increment: 1 },
          failureCode: code.slice(0, 80),
          failureMessage: message.slice(0, 500),
        },
      });
    });
  }
}
