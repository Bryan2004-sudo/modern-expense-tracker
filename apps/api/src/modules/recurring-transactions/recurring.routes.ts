import {
  createRecurringTransactionSchema,
  updateRecurringTransactionSchema,
  recurringTransactionIdParamsSchema,
  listRecurringTransactionsQuerySchema,
  recurringOccurrencesQuerySchema,
  emptyActionSchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { RecurringController } from './recurring.controller';
import type { RecurringService } from './recurring.service';
import type { RecurringProcessor } from './recurring.processor';
export function createRecurringRouter(
  service: RecurringService,
  processor: Pick<RecurringProcessor, 'run'>,
): Router {
  const router = Router();
  const c = new RecurringController(service, processor);
  router.get(
    '/',
    validate({ query: listRecurringTransactionsQuerySchema }),
    asyncHandler(c.list.bind(c)),
  );
  router.post(
    '/run-due',
    validate({ body: emptyActionSchema, query: emptyActionSchema }),
    asyncHandler(c.run.bind(c)),
  );
  router.post(
    '/',
    validate({ body: createRecurringTransactionSchema }),
    asyncHandler(c.create.bind(c)),
  );
  router.get(
    '/:id',
    validate({ params: recurringTransactionIdParamsSchema }),
    asyncHandler(c.get.bind(c)),
  );
  router.get(
    '/:id/occurrences',
    validate({
      params: recurringTransactionIdParamsSchema,
      query: recurringOccurrencesQuerySchema,
    }),
    asyncHandler(c.occurrences.bind(c)),
  );
  router.patch(
    '/:id',
    validate({
      params: recurringTransactionIdParamsSchema,
      body: updateRecurringTransactionSchema,
    }),
    asyncHandler(c.update.bind(c)),
  );
  router.post(
    '/:id/pause',
    validate({ params: recurringTransactionIdParamsSchema, body: emptyActionSchema }),
    asyncHandler(c.pause.bind(c)),
  );
  router.post(
    '/:id/resume',
    validate({ params: recurringTransactionIdParamsSchema, body: emptyActionSchema }),
    asyncHandler(c.resume.bind(c)),
  );
  router.delete(
    '/:id',
    validate({ params: recurringTransactionIdParamsSchema }),
    asyncHandler(c.stop.bind(c)),
  );
  return router;
}
