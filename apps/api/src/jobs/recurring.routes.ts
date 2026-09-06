import { emptyActionSchema } from '@expense-tracker/contracts';
import { Router } from 'express';
import { authenticateJob } from '../middleware/authenticate-job';
import { validate } from '../middleware/validate';
import { asyncHandler } from '../shared/http/async-handler';
import type { RecurringProcessor } from '../modules/recurring-transactions/recurring.processor';
import { RecurringJobController } from './recurring.controller';
export function createRecurringJobRouter(
  processor: Pick<RecurringProcessor, 'run'>,
  secret?: string,
): Router {
  const router = Router();
  const c = new RecurringJobController(processor);
  router.post(
    '/recurring-transactions',
    authenticateJob(secret),
    validate({ body: emptyActionSchema, query: emptyActionSchema }),
    asyncHandler(c.run.bind(c)),
  );
  return router;
}
