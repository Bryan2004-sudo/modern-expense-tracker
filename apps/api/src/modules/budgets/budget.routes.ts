import {
  budgetIdParamsSchema,
  createBudgetSchema,
  listBudgetsQuerySchema,
  updateBudgetSchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { BudgetController } from './budget.controller';
import { PrismaBudgetRepository } from './budget.repository';
import { BudgetService } from './budget.service';

export function createBudgetRouter(
  service = new BudgetService(new PrismaBudgetRepository()),
): Router {
  const router = Router();
  const controller = new BudgetController(service);
  router.get(
    '/',
    validate({ query: listBudgetsQuerySchema }),
    asyncHandler(controller.list.bind(controller)),
  );
  // Literal paths precede /:id, otherwise "summary" would be parsed as an ID.
  router.get(
    '/summary',
    validate({ query: listBudgetsQuerySchema }),
    asyncHandler(controller.summary.bind(controller)),
  );
  router.get(
    '/:id',
    validate({ params: budgetIdParamsSchema }),
    asyncHandler(controller.get.bind(controller)),
  );
  router.post(
    '/',
    validate({ body: createBudgetSchema }),
    asyncHandler(controller.create.bind(controller)),
  );
  router.patch(
    '/:id',
    validate({ params: budgetIdParamsSchema, body: updateBudgetSchema }),
    asyncHandler(controller.update.bind(controller)),
  );
  router.delete(
    '/:id',
    validate({ params: budgetIdParamsSchema }),
    asyncHandler(controller.delete.bind(controller)),
  );
  return router;
}
