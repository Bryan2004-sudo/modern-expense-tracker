import {
  accountIdParamsSchema,
  createAccountSchema,
  listAccountsQuerySchema,
  updateAccountSchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import type { CurrencyServicePort } from '../currencies/currency.types';
import { AccountController } from './account.controller';
import { PrismaAccountRepository } from './account.repository';
import { AccountService } from './account.service';

export function createAccountRouter(currencyService: CurrencyServicePort): Router {
  const router = Router();
  const controller = new AccountController(
    new AccountService(new PrismaAccountRepository(), currencyService),
  );

  router.get(
    '/',
    validate({ query: listAccountsQuerySchema }),
    asyncHandler(controller.list.bind(controller)),
  );
  router.get(
    '/:id',
    validate({ params: accountIdParamsSchema }),
    asyncHandler(controller.get.bind(controller)),
  );
  router.post(
    '/',
    validate({ body: createAccountSchema }),
    asyncHandler(controller.create.bind(controller)),
  );
  router.patch(
    '/:id',
    validate({ params: accountIdParamsSchema, body: updateAccountSchema }),
    asyncHandler(controller.update.bind(controller)),
  );
  router.delete(
    '/:id',
    validate({ params: accountIdParamsSchema }),
    asyncHandler(controller.delete.bind(controller)),
  );

  return router;
}
