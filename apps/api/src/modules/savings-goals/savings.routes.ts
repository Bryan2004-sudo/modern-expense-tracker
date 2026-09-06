import {
  createSavingsGoalSchema,
  updateSavingsGoalSchema,
  createSavingsContributionSchema,
  linkSavingsTransferSchema,
  listSavingsGoalsQuerySchema,
  savingsHistoryQuerySchema,
  savingsGoalIdParamsSchema,
  savingsContributionIdParamsSchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { PrismaAccountRepository } from '../accounts/account.repository';
import type { CurrencyServicePort } from '../currencies/currency.types';
import { SavingsController } from './savings.controller';
import { PrismaSavingsRepository } from './savings.repository';
import { SavingsService } from './savings.service';
export function createSavingsRouter(
  currency: CurrencyServicePort,
  service = new SavingsService(
    new PrismaSavingsRepository(),
    currency,
    new PrismaAccountRepository(),
  ),
): Router {
  const router = Router();
  const c = new SavingsController(service);
  router.get('/', validate({ query: listSavingsGoalsQuerySchema }), asyncHandler(c.list.bind(c)));
  router.get(
    '/eligible-transfers',
    validate({ query: savingsHistoryQuerySchema }),
    asyncHandler(c.eligible.bind(c)),
  );
  router.post('/', validate({ body: createSavingsGoalSchema }), asyncHandler(c.create.bind(c)));
  router.get('/:id', validate({ params: savingsGoalIdParamsSchema }), asyncHandler(c.get.bind(c)));
  router.patch(
    '/:id',
    validate({ params: savingsGoalIdParamsSchema, body: updateSavingsGoalSchema }),
    asyncHandler(c.update.bind(c)),
  );
  router.delete(
    '/:id',
    validate({ params: savingsGoalIdParamsSchema }),
    asyncHandler(c.archive.bind(c)),
  );
  router.get(
    '/:id/contributions',
    validate({ params: savingsGoalIdParamsSchema, query: savingsHistoryQuerySchema }),
    asyncHandler(c.history.bind(c)),
  );
  router.post(
    '/:id/contributions',
    validate({ params: savingsGoalIdParamsSchema, body: createSavingsContributionSchema }),
    asyncHandler(c.contribute.bind(c)),
  );
  router.post(
    '/:id/link-transfer',
    validate({ params: savingsGoalIdParamsSchema, body: linkSavingsTransferSchema }),
    asyncHandler(c.link.bind(c)),
  );
  router.delete(
    '/:id/contributions/:contributionId',
    validate({ params: savingsContributionIdParamsSchema }),
    asyncHandler(c.remove.bind(c)),
  );
  return router;
}
