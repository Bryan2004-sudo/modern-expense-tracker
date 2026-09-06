import { PrismaAccountRepository } from '../accounts/account.repository';
import { PrismaCategoryRepository } from '../categories/category.repository';
import type { CurrencyServicePort } from '../currencies/currency.types';
import { PrismaTransactionRepository } from '../transactions/transaction.repository';
import { TransactionService } from '../transactions/transaction.service';
import { RecurringProcessor } from './recurring.processor';
import { PrismaRecurringRepository } from './recurring.repository';
import { RecurringService } from './recurring.service';
export function createRecurringModule(currency: CurrencyServicePort) {
  const repository = new PrismaRecurringRepository();
  const accounts = new PrismaAccountRepository();
  const categories = new PrismaCategoryRepository();
  const transactions = new TransactionService(
    new PrismaTransactionRepository(),
    accounts,
    categories,
    currency,
  );
  return {
    service: new RecurringService(repository, accounts, categories),
    processor: new RecurringProcessor(repository, transactions),
  };
}
