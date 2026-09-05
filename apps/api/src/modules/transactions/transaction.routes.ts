import {
  createTransactionSchema,
  listTransactionsQuerySchema,
  transactionIdParamsSchema,
  updateTransactionSchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { PrismaAccountRepository } from '../accounts/account.repository';
import { PrismaCategoryRepository } from '../categories/category.repository';
import type { CurrencyServicePort } from '../currencies/currency.types';
import { TransactionController } from './transaction.controller';
import { PrismaTransactionRepository } from './transaction.repository';
import { TransactionService } from './transaction.service';

export function createTransactionRouter(currencyService: CurrencyServicePort): Router {
  const router = Router();
  const controller = new TransactionController(
    new TransactionService(
      new PrismaTransactionRepository(),
      new PrismaAccountRepository(),
      new PrismaCategoryRepository(),
      currencyService,
    ),
  );

  router.get(
    '/',
    validate({ query: listTransactionsQuerySchema }),
    asyncHandler(controller.list.bind(controller)),
  );
  router.get(
    '/:id',
    validate({ params: transactionIdParamsSchema }),
    asyncHandler(controller.get.bind(controller)),
  );
  router.post(
    '/',
    validate({ body: createTransactionSchema }),
    asyncHandler(controller.create.bind(controller)),
  );
  router.patch(
    '/:id',
    validate({ params: transactionIdParamsSchema, body: updateTransactionSchema }),
    asyncHandler(controller.update.bind(controller)),
  );
  router.delete(
    '/:id',
    validate({ params: transactionIdParamsSchema }),
    asyncHandler(controller.delete.bind(controller)),
  );

  return router;
}
