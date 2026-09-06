import {
  createRecurringTransactionSchema,
  dateInTimeZone,
  parseCalendarDate,
  shiftCalendarDays,
} from '@expense-tracker/contracts';
import type {
  CreateRecurringTransactionInput,
  UpdateRecurringTransactionInput,
  ListRecurringTransactionsQuery,
  RecurringTransactionDto,
  RecurringOccurrencesQuery,
  PageDto,
  RecurringOccurrenceDto,
} from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import { positiveMoney } from '../../shared/utils/fixed-money';
import type { AccountRepository } from '../accounts/account.repository';
import type { CategoryRepository } from '../categories/category.repository';
import { nextOccurrence } from './recurrence-calculator';
import type { RecurrenceSchedule } from './recurrence-calculator';
import type { RecurringRecord, RecurringRepository, RecurringSave } from './recurring.types';

export function recurrenceSchedule(record: RecurringRecord): RecurrenceSchedule {
  return {
    ...record,
    startOn: record.startOn.toISOString().slice(0, 10),
    endOn: record.endOn?.toISOString().slice(0, 10) ?? null,
  };
}
export function recurringDto(record: RecurringRecord): RecurringTransactionDto {
  return {
    id: record.id,
    type: record.type,
    amount: positiveMoney(record.amount),
    accountId: record.accountId,
    destinationAccountId: record.destinationAccountId,
    categoryId: record.categoryId,
    notes: record.notes,
    frequency: record.frequency,
    interval: record.interval,
    dayOfWeek: record.dayOfWeek,
    dayOfMonth: record.dayOfMonth,
    monthOfYear: record.monthOfYear,
    timeZone: record.timeZone,
    status: record.status,
    currencyCode: record.currencyCode,
    accountName: record.accountName,
    destinationAccountName: record.destinationAccountName,
    categoryName: record.categoryName,
    lastFailure: record.lastFailure,
    startOn: record.startOn.toISOString().slice(0, 10),
    endOn: record.endOn?.toISOString().slice(0, 10) ?? null,
    nextRunAt: record.nextRunAt.toISOString(),
    nextScheduledOn:
      record.status === 'COMPLETED' ? null : dateInTimeZone(record.nextRunAt, record.timeZone),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
export class RecurringService {
  public constructor(
    private readonly repository: RecurringRepository,
    private readonly accounts: Pick<AccountRepository, 'findById'>,
    private readonly categories: Pick<CategoryRepository, 'findById'>,
    private readonly now: () => Date = () => new Date(),
  ) {}
  public async list(
    userId: string,
    query: ListRecurringTransactionsQuery,
  ): Promise<PageDto<RecurringTransactionDto>> {
    const page = await this.repository.list(userId, query);
    return { ...page, items: page.items.map(recurringDto) };
  }
  public async get(userId: string, id: string): Promise<RecurringTransactionDto> {
    return recurringDto(await this.require(userId, id));
  }
  public async create(
    userId: string,
    input: CreateRecurringTransactionInput,
  ): Promise<RecurringTransactionDto> {
    const canonical = createRecurringTransactionSchema.parse(input);
    await this.validateReferences(userId, canonical);
    const schedule = this.asSchedule(canonical);
    const next = nextOccurrence(schedule, canonical.startOn);
    if (!next)
      throw new AppError(
        422,
        'NO_SCHEDULED_DATE',
        'No occurrence falls inside the selected start and end dates.',
      );
    return recurringDto(
      await this.repository.create(userId, this.save(canonical, next.at, 'ACTIVE')),
    );
  }
  public async update(
    userId: string,
    id: string,
    input: UpdateRecurringTransactionInput,
  ): Promise<RecurringTransactionDto> {
    const current = await this.require(userId, id);
    const original = {
      type: current.type,
      amount: current.amount,
      accountId: current.accountId,
      destinationAccountId: current.destinationAccountId,
      categoryId: current.categoryId,
      notes: current.notes,
      ...recurrenceSchedule(current),
    };
    // Pick only schema fields: no owner IDs/status/timestamps from the client.
    const canonical = createRecurringTransactionSchema.parse({
      type: original.type,
      amount: original.amount,
      accountId: original.accountId,
      destinationAccountId: original.destinationAccountId,
      categoryId: original.categoryId,
      notes: original.notes,
      frequency: original.frequency,
      interval: original.interval,
      dayOfWeek: original.dayOfWeek,
      dayOfMonth: original.dayOfMonth,
      monthOfYear: original.monthOfYear,
      startOn: original.startOn,
      endOn: original.endOn,
      timeZone: original.timeZone,
      ...input,
    });
    await this.validateReferences(userId, canonical);
    const scheduleKeys: (keyof RecurrenceSchedule)[] = [
      'frequency',
      'interval',
      'dayOfWeek',
      'dayOfMonth',
      'monthOfYear',
      'startOn',
      'endOn',
      'timeZone',
    ];
    const scheduleChanged = scheduleKeys.some(
      (key) => key in input && canonical[key] !== original[key],
    );
    let next = current.nextRunAt;
    let status = current.status;
    if (scheduleChanged || status === 'COMPLETED') {
      const last = await this.repository.lastProcessedDate(userId, id);
      let cutoff = dateInTimeZone(this.now(), canonical.timeZone);
      if (last && shiftCalendarDays(last, 1) > cutoff) cutoff = shiftCalendarDays(last, 1);
      const calculated = nextOccurrence(this.asSchedule(canonical), cutoff);
      if (!calculated)
        throw new AppError(
          422,
          'NO_SCHEDULED_DATE',
          'The edited schedule has no remaining occurrence. Extend its end date.',
        );
      next = calculated.at;
      if (status === 'COMPLETED') status = 'PAUSED';
    }
    return recurringDto(await this.repository.update(current, this.save(canonical, next, status)));
  }
  public async pause(userId: string, id: string): Promise<RecurringTransactionDto> {
    const current = await this.require(userId, id);
    if (current.status === 'COMPLETED')
      throw new AppError(
        409,
        'SCHEDULE_COMPLETED',
        'This schedule has finished. Edit it to plan new occurrences.',
      );
    return recurringDto(await this.repository.update(current, { status: 'PAUSED' }));
  }
  public async resume(userId: string, id: string): Promise<RecurringTransactionDto> {
    const current = await this.require(userId, id);
    if (current.status === 'COMPLETED')
      throw new AppError(409, 'SCHEDULE_COMPLETED', 'Edit the schedule before resuming it.');
    await this.validateReferences(userId, this.inputFromRecord(current));
    // Preserve the cursor: resuming catches up dates missed while paused.
    return recurringDto(await this.repository.update(current, { status: 'ACTIVE' }));
  }
  public async stop(userId: string, id: string): Promise<{ id: string; disposition: 'completed' }> {
    const current = await this.require(userId, id);
    await this.repository.update(current, { status: 'COMPLETED' });
    return { id, disposition: 'completed' };
  }
  public async occurrences(
    userId: string,
    id: string,
    query: RecurringOccurrencesQuery,
  ): Promise<PageDto<RecurringOccurrenceDto>> {
    await this.require(userId, id);
    return this.repository.occurrences(userId, id, query);
  }
  private async require(userId: string, id: string): Promise<RecurringRecord> {
    const record = await this.repository.find(userId, id);
    if (!record || record.userId !== userId)
      throw new AppError(404, 'RECURRING_NOT_FOUND', 'The requested schedule was not found.');
    return record;
  }
  private inputFromRecord(record: RecurringRecord): CreateRecurringTransactionInput {
    return {
      type: record.type,
      amount: record.amount,
      accountId: record.accountId,
      destinationAccountId: record.destinationAccountId,
      categoryId: record.categoryId,
      notes: record.notes,
      ...this.asSchedule({
        ...record,
        startOn: record.startOn.toISOString().slice(0, 10),
        endOn: record.endOn?.toISOString().slice(0, 10) ?? null,
      }),
    };
  }
  private asSchedule(input: CreateRecurringTransactionInput): RecurrenceSchedule {
    return {
      frequency: input.frequency,
      interval: input.interval,
      startOn: input.startOn,
      endOn: input.endOn ?? null,
      dayOfWeek: input.dayOfWeek ?? null,
      dayOfMonth: input.dayOfMonth ?? null,
      monthOfYear: input.monthOfYear ?? null,
      timeZone: input.timeZone,
    };
  }
  private save(
    input: CreateRecurringTransactionInput,
    nextRunAt: Date,
    status: RecurringSave['status'],
  ): RecurringSave {
    return {
      ...this.asSchedule(input),
      startOn: parseCalendarDate(input.startOn),
      endOn: input.endOn ? parseCalendarDate(input.endOn) : null,
      type: input.type,
      amount: positiveMoney(input.amount),
      accountId: input.accountId,
      destinationAccountId: input.destinationAccountId ?? null,
      categoryId: input.categoryId ?? null,
      notes: input.notes?.trim() || null,
      nextRunAt,
      status,
    };
  }
  private async validateReferences(
    userId: string,
    input: CreateRecurringTransactionInput,
  ): Promise<void> {
    positiveMoney(input.amount);
    const source = await this.accounts.findById(userId, input.accountId);
    if (!source || source.userId !== userId)
      throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'The selected account was not found.');
    if (source.isArchived)
      throw new AppError(
        409,
        'ACCOUNT_ARCHIVED',
        'Restore the source account before using it in a schedule.',
      );
    if (input.type === 'TRANSFER') {
      const destination = input.destinationAccountId
        ? await this.accounts.findById(userId, input.destinationAccountId)
        : null;
      if (!destination || destination.userId !== userId)
        throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'The destination account was not found.');
      if (destination.isArchived)
        throw new AppError(
          409,
          'ACCOUNT_ARCHIVED',
          'Restore the destination account before using it in a schedule.',
        );
    } else {
      const category = input.categoryId
        ? await this.categories.findById(userId, input.categoryId)
        : null;
      if (!category || category.userId !== userId)
        throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The category was not found.');
      if (category.isArchived)
        throw new AppError(
          409,
          'CATEGORY_ARCHIVED',
          'Restore the category before using it in a schedule.',
        );
      if (category.type !== input.type)
        throw new AppError(
          422,
          'CATEGORY_TYPE_MISMATCH',
          'The category type must match the scheduled transaction.',
        );
    }
  }
}
