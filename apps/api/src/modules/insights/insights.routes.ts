import { Router } from 'express';
import { insightsQuerySchema } from '@expense-tracker/contracts';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { InsightsController } from './insights.controller';
import { PrismaInsightsRepository } from './insights.repository';
import { InsightsService } from './insights.service';
export function createInsightsRouter(
  service = new InsightsService(new PrismaInsightsRepository()),
): Router {
  const router = Router();
  const controller = new InsightsController(service);
  router.get(
    '/',
    validate({ query: insightsQuerySchema }),
    asyncHandler(controller.overview.bind(controller)),
  );
  return router;
}
