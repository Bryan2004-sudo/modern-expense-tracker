import { dateInTimeZone, shiftCalendarDays } from '@expense-tracker/contracts';
import type { CreateTransactionInput, RecurringRunResultDto } from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import type { SaveTransactionRecord } from '../transactions/transaction.types';
import { nextOccurrence } from './recurrence-calculator';
import { recurrenceSchedule } from './recurring.service';
import type { RecurringRepository } from './recurring.types';
export interface TransactionPreparer {
  prepare(userId: string, input: CreateTransactionInput): Promise<SaveTransactionRecord>;
}

export class RecurringProcessor {
  public constructor(
    private readonly repository: RecurringRepository,
    private readonly transactions: TransactionPreparer,
    private readonly now: () => Date = () => new Date(),
  ) {}
  public async run(userId?: string, limit = 25): Promise<RecurringRunResultDto> {
    const batchLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const result: RecurringRunResultDto = {
      generated: 0,
      failed: 0,
      skipped: 0,
      processed: 0,
      hasMore: false,
    };
    const exclude = new Set<string>();
    const started = Date.now();
    const asOf = this.now();
    // Never use setInterval alone as the source of truth: nextRunAt in the
    // database survives restarts and catches up all missed dates in batches.
    while (result.processed < batchLimit && Date.now() - started < 45_000) {
      const [schedule] = await this.repository.findDue(asOf, userId, [...exclude], 1);
      if (!schedule) break;
      const scheduledFor = dateInTimeZone(schedule.nextRunAt, schedule.timeZone);
      result.processed += 1;
      try {
        const next = nextOccurrence(
          recurrenceSchedule(schedule),
          shiftCalendarDays(scheduledFor, 1),
        );
        // Official FX I/O happens BEFORE a database transaction/row lock.
        const prepared = await this.transactions.prepare(schedule.userId, {
          type: schedule.type,
          amount: schedule.amount,
          accountId: schedule.accountId,
          destinationAccountId: schedule.destinationAccountId,
          categoryId: schedule.categoryId,
          occurredOn: scheduledFor,
          notes: schedule.notes,
        });
        const committed = await this.repository.commitOccurrence(
          schedule,
          scheduledFor,
          prepared,
          next?.at ?? null,
        );
        result[committed] += 1;
        if (committed === 'skipped') exclude.add(schedule.id);
      } catch (error: unknown) {
        // Do not persist private SQL, credentials, provider bodies or tokens.
        const code = error instanceof AppError ? error.code : 'GENERATION_FAILED';
        const message =
          error instanceof AppError
            ? error.message
            : 'Generation failed. Check the API logs or try again.';
        await this.repository.recordFailure(schedule, scheduledFor, code, message);
        result.failed += 1;
        exclude.add(schedule.id); // One failed occurrence must not starve others.
      }
    }
    result.hasMore = (await this.repository.findDue(asOf, userId, [...exclude], 1)).length > 0;
    return result;
  }
}
