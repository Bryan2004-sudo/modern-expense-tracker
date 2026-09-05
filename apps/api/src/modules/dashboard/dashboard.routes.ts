import { Router } from 'express';
import { asyncHandler } from '../../shared/http/async-handler';
import { PrismaAccountRepository } from '../accounts/account.repository';
import { AccountService } from '../accounts/account.service';
import { PrismaCategoryRepository } from '../categories/category.repository';
import type { CurrencyServicePort } from '../currencies/currency.types';
import { PrismaTransactionRepository } from '../transactions/transaction.repository';
import { TransactionService } from '../transactions/transaction.service';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

export function createDashboardRouter(currencyService: CurrencyServicePort): Router {
  const router = Router();
  const accountRepository = new PrismaAccountRepository();
  const categoryRepository = new PrismaCategoryRepository();
  const transactionRepository = new PrismaTransactionRepository();
  const accountService = new AccountService(accountRepository, currencyService);
  const transactionService = new TransactionService(
    transactionRepository,
    accountRepository,
    categoryRepository,
    currencyService,
  );
  const controller = new DashboardController(
    new DashboardService(accountService, transactionRepository, transactionService),
  );

  router.get('/', asyncHandler(controller.summary.bind(controller)));
  return router;
}
