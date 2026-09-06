import { analyticsPeriodQuerySchema } from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { AnalyticsController } from './analytics.controller';
import { PrismaAnalyticsRepository } from './analytics.repository';
import { AnalyticsService } from './analytics.service';
export function createAnalyticsRouter(
  service = new AnalyticsService(new PrismaAnalyticsRepository()),
): Router {
  const router = Router();
  const controller = new AnalyticsController(service);
  router.get(
    '/overview',
    validate({ query: analyticsPeriodQuerySchema }),
    asyncHandler(controller.overview.bind(controller)),
  );
  return router;
}
