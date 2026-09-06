import type {
  PageDto,
  RecurringOccurrenceDto,
  RecurringTransactionDto,
  RecurringTransactionStatus,
  ListRecurringTransactionsQuery,
  RecurringOccurrencesQuery,
} from '@expense-tracker/contracts';
import type { SaveTransactionRecord } from '../transactions/transaction.types';
export interface RecurringRecord
  extends Omit<
    RecurringTransactionDto,
    'startOn' | 'endOn' | 'nextRunAt' | 'createdAt' | 'updatedAt' | 'nextScheduledOn'
  > {
  userId: string;
  startOn: Date;
  endOn: Date | null;
  nextRunAt: Date;
  createdAt: Date;
  updatedAt: Date;
}
export type RecurringSave = Pick<
  RecurringRecord,
  | 'type'
  | 'amount'
  | 'accountId'
  | 'destinationAccountId'
  | 'categoryId'
  | 'notes'
  | 'frequency'
  | 'interval'
  | 'dayOfWeek'
  | 'dayOfMonth'
  | 'monthOfYear'
  | 'startOn'
  | 'endOn'
  | 'timeZone'
  | 'nextRunAt'
  | 'status'
>;
export interface RecurringRepository {
  list(userId: string, query: ListRecurringTransactionsQuery): Promise<PageDto<RecurringRecord>>;
  find(userId: string, id: string): Promise<RecurringRecord | null>;
  create(userId: string, input: RecurringSave): Promise<RecurringRecord>;
  update(expected: RecurringRecord, input: Partial<RecurringSave>): Promise<RecurringRecord>;
  lastProcessedDate(userId: string, id: string): Promise<string | null>;
  occurrences(
    userId: string,
    id: string,
    query: RecurringOccurrencesQuery,
  ): Promise<PageDto<RecurringOccurrenceDto>>;
  findDue(
    now: Date,
    userId: string | undefined,
    exclude: string[],
    limit: number,
  ): Promise<RecurringRecord[]>;
  commitOccurrence(
    expected: RecurringRecord,
    scheduledFor: string,
    input: SaveTransactionRecord,
    nextRunAt: Date | null,
  ): Promise<'generated' | 'skipped'>;
  recordFailure(
    expected: RecurringRecord,
    scheduledFor: string,
    code: string,
    message: string,
  ): Promise<void>;
}
export function recurrenceRevision(record: RecurringRecord): string {
  // Also compare financial fields: updatedAt alone has millisecond resolution.
  return JSON.stringify([
    record.userId,
    record.id,
    record.updatedAt.toISOString(),
    record.nextRunAt.toISOString(),
    record.status,
    record.type,
    record.amount,
    record.accountId,
    record.destinationAccountId,
    record.categoryId,
    record.notes,
    record.frequency,
    record.interval,
    record.dayOfWeek,
    record.dayOfMonth,
    record.monthOfYear,
    record.startOn.toISOString(),
    record.endOn?.toISOString(),
    record.timeZone,
  ]);
}
export const terminalOccurrenceStatuses = ['GENERATED', 'SKIPPED'] as const;
export function activeAfterNext(next: Date | null): RecurringTransactionStatus {
  return next ? 'ACTIVE' : 'COMPLETED';
}
