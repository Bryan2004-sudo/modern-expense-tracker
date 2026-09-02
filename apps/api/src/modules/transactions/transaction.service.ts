import {
  createTransactionSchema,
  type CreateTransactionInput,
  type ListTransactionsQuery,
  type PaginationMeta,
  type TransactionDto,
  type UpdateTransactionInput,
} from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import { AppError } from '../../shared/errors/app-error';
import { fromIsoDate, toIsoDate } from '../../shared/utils/date';
import type { AccountRepository } from '../accounts/account.repository';
import type { AccountRecord } from '../accounts/account.types';
import type { CategoryRepository } from '../categories/category.repository';
import type { CategoryRecord } from '../categories/category.types';
import type { TransactionRepository } from './transaction.repository';
import type { SaveTransactionRecord, TransactionRecord } from './transaction.types';

function toDto(transaction: TransactionRecord): TransactionDto {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: new Decimal(transaction.amount).toFixed(4),
    occurredOn: toIsoDate(transaction.occurredOn),
    notes: transaction.notes,
    account: transaction.account,
    destinationAccount: transaction.destinationAccount,
    category: transaction.category,
    createdAt: transaction.createdAt.toISOString(),
    updatedAt: transaction.updatedAt.toISOString(),
  };
}

export interface TransactionPageDto {
  items: TransactionDto[];
  meta: PaginationMeta;
}

export class TransactionService {
  public constructor(
    private readonly repository: TransactionRepository,
    private readonly accountRepository: AccountRepository,
    private readonly categoryRepository: CategoryRepository,
  ) {}

  public async list(userId: string, query: ListTransactionsQuery): Promise<TransactionPageDto> {
    const page = await this.repository.findPage(userId, query);
    return {
      items: page.items.map(toDto),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        totalItems: page.totalItems,
        totalPages: Math.ceil(page.totalItems / query.pageSize),
      },
    };
  }

  public async get(userId: string, id: string): Promise<TransactionDto> {
    return toDto(await this.requireTransaction(userId, id));
  }

  public async create(userId: string, input: CreateTransactionInput): Promise<TransactionDto> {
    const canonical = createTransactionSchema.parse(input);
    await this.validateReferences(userId, canonical);
    return toDto(await this.repository.create(this.toSaveRecord(userId, canonical)));
  }

  public async update(
    userId: string,
    id: string,
    input: UpdateTransactionInput,
  ): Promise<TransactionDto> {
    const current = await this.requireTransaction(userId, id);
    const merged = createTransactionSchema.parse({
      type: input.type ?? current.type,
      amount: input.amount ?? current.amount,
      accountId: input.accountId ?? current.accountId,
      destinationAccountId:
        input.destinationAccountId !== undefined
          ? input.destinationAccountId
          : current.destinationAccountId,
      categoryId: input.categoryId !== undefined ? input.categoryId : current.categoryId,
      occurredOn: input.occurredOn ?? toIsoDate(current.occurredOn),
      notes: input.notes !== undefined ? input.notes : current.notes,
    });

    await this.validateReferences(userId, merged, current);
    const save = this.toSaveRecord(userId, merged);
    return toDto(
      await this.repository.update(userId, id, {
        type: save.type,
        amount: save.amount,
        accountId: save.accountId,
        destinationAccountId: save.destinationAccountId,
        categoryId: save.categoryId,
        occurredOn: save.occurredOn,
        notes: save.notes,
      }),
    );
  }

  public async delete(userId: string, id: string): Promise<{ id: string; deleted: true }> {
    await this.requireTransaction(userId, id);
    await this.repository.delete(userId, id);
    return { id, deleted: true };
  }

  public async recent(userId: string, limit: number): Promise<TransactionDto[]> {
    return (await this.repository.findRecent(userId, limit)).map(toDto);
  }

  private async validateReferences(
    userId: string,
    input: CreateTransactionInput,
    existing?: TransactionRecord,
  ): Promise<void> {
    const source = await this.requireAccount(userId, input.accountId);
    this.assertAccountAvailable(source, existing?.accountId === source.id);

    if (input.type === 'TRANSFER') {
      const destination = await this.requireAccount(userId, input.destinationAccountId as string);
      this.assertAccountAvailable(destination, existing?.destinationAccountId === destination.id);
      return;
    }

    const category = await this.requireCategory(userId, input.categoryId as string);
    if (category.isArchived && existing?.categoryId !== category.id) {
      throw new AppError(
        409,
        'CATEGORY_ARCHIVED',
        'Archived categories cannot be assigned to new transactions.',
      );
    }
    if (category.type !== input.type) {
      throw new AppError(
        422,
        'CATEGORY_TYPE_MISMATCH',
        `An ${input.type.toLowerCase()} transaction requires an ${input.type.toLowerCase()} category.`,
      );
    }
  }

  private async requireAccount(userId: string, id: string): Promise<AccountRecord> {
    const account = await this.accountRepository.findById(userId, id);
    if (!account) {
      throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'The selected account was not found.');
    }
    return account;
  }

  private async requireCategory(userId: string, id: string): Promise<CategoryRecord> {
    const category = await this.categoryRepository.findById(userId, id);
    if (!category) {
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The selected category was not found.');
    }
    return category;
  }

  private assertAccountAvailable(account: AccountRecord, existingReference: boolean): void {
    if (account.isArchived && !existingReference) {
      throw new AppError(
        409,
        'ACCOUNT_ARCHIVED',
        'Archived accounts cannot be assigned to new transactions.',
      );
    }
  }

  private async requireTransaction(userId: string, id: string): Promise<TransactionRecord> {
    const transaction = await this.repository.findById(userId, id);
    if (!transaction) {
      throw new AppError(404, 'TRANSACTION_NOT_FOUND', 'The requested transaction was not found.');
    }
    return transaction;
  }

  private toSaveRecord(userId: string, input: CreateTransactionInput): SaveTransactionRecord {
    return {
      userId,
      type: input.type,
      amount: new Decimal(input.amount).toFixed(4),
      accountId: input.accountId,
      destinationAccountId:
        input.type === 'TRANSFER' ? (input.destinationAccountId as string) : null,
      categoryId: input.type === 'TRANSFER' ? null : (input.categoryId as string),
      occurredOn: fromIsoDate(input.occurredOn),
      notes: input.notes?.trim() ? input.notes.trim() : null,
    };
  }
}
