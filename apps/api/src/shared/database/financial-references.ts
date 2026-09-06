import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../errors/app-error';
import type { SaveTransactionRecord } from '../../modules/transactions/transaction.types';

/** Recheck ownership and eligibility at the write boundary. Shared row locks
 * stop account/category archiving between validation and the ledger insert.
 * Callers already applied the business rules in their services. */
export async function assertWritableFinancialReferences(
  tx: Prisma.TransactionClient,
  input: Pick<
    SaveTransactionRecord,
    'userId' | 'accountId' | 'destinationAccountId' | 'categoryId' | 'type'
  > &
    Partial<
      Pick<SaveTransactionRecord, 'currencyCode' | 'destinationCurrencyCode' | 'baseCurrencyCode'>
    >,
): Promise<void> {
  const accounts = await tx.$queryRaw<
    Array<{ id: string; currency_code: string; is_archived: boolean }>
  >`
    SELECT id, currency_code, is_archived FROM accounts
    WHERE user_id = ${input.userId}::uuid
      AND id IN (${input.accountId}::uuid, ${input.destinationAccountId ?? input.accountId}::uuid)
    ORDER BY id FOR SHARE`;
  const source = accounts.find((account) => account.id === input.accountId);
  const destination = input.destinationAccountId
    ? accounts.find((account) => account.id === input.destinationAccountId)
    : null;
  if (!source || (input.destinationAccountId && !destination))
    throw new AppError(404, 'ACCOUNT_NOT_FOUND', 'A selected account is no longer available.');
  if (source.is_archived || destination?.is_archived)
    throw new AppError(
      409,
      'ACCOUNT_ARCHIVED',
      'A selected account is archived. Restore it and try again.',
    );
  if (
    (input.currencyCode && source.currency_code.trim() !== input.currencyCode) ||
    (destination &&
      input.destinationCurrencyCode &&
      destination.currency_code.trim() !== input.destinationCurrencyCode)
  ) {
    throw new AppError(
      409,
      'ACCOUNT_CURRENCY_CHANGED',
      'Account currency changed during preparation. Try again.',
    );
  }
  if (input.type === 'TRANSFER') {
    if (!destination || source.id === destination.id || input.categoryId)
      throw new AppError(
        422,
        'INVALID_TRANSFER',
        'Choose two different accounts and no category for a transfer.',
      );
  } else {
    if (!input.categoryId || destination)
      throw new AppError(
        422,
        'CATEGORY_REQUIRED',
        'Income and expenses require a category and no destination account.',
      );
    const [category] = await tx.$queryRaw<Array<{ type: string; is_archived: boolean }>>`
      SELECT type, is_archived FROM categories WHERE id = ${input.categoryId}::uuid AND user_id = ${input.userId}::uuid FOR SHARE`;
    if (!category)
      throw new AppError(404, 'CATEGORY_NOT_FOUND', 'The category is no longer available.');
    if (category.is_archived)
      throw new AppError(409, 'CATEGORY_ARCHIVED', 'The selected category is archived.');
    if (category.type !== input.type)
      throw new AppError(
        422,
        'CATEGORY_TYPE_MISMATCH',
        'The category type changed. Choose a matching category.',
      );
  }
  if (input.baseCurrencyCode) {
    const owner = await tx.user.findUnique({
      where: { id: input.userId },
      select: { baseCurrency: true },
    });
    if (!owner || owner.baseCurrency.trim() !== input.baseCurrencyCode)
      throw new AppError(
        409,
        'BASE_CURRENCY_CHANGED',
        'Your reporting currency changed. Try again.',
      );
  }
}
