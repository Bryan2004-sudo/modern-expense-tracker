import { Router } from 'express';
import { asyncHandler } from '../../shared/http/async-handler';
import { PrismaAccountRepository } from '../accounts/account.repository';
import { PrismaCategoryRepository } from '../categories/category.repository';
import { PrismaTransactionRepository } from '../transactions/transaction.repository';
import { TransactionService } from '../transactions/transaction.service';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

export function createDashboardRouter(): Router {
  const router = Router();
  const accountRepository = new PrismaAccountRepository();
  const categoryRepository = new PrismaCategoryRepository();
  const transactionRepository = new PrismaTransactionRepository();
  const transactionService = new TransactionService(
    transactionRepository,
    accountRepository,
    categoryRepository,
  );
  const controller = new DashboardController(
    new DashboardService(accountRepository, transactionRepository, transactionService),
  );

  router.get('/', asyncHandler(controller.summary.bind(controller)));
  return router;
}
