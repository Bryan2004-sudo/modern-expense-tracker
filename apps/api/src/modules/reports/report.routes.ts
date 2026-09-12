import { Router } from 'express';
import { exportReportQuerySchema } from '@expense-tracker/contracts';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { ReportController } from './report.controller';
import { PrismaReportRepository } from './report.repository';
import { FileReportRenderer } from './report.renderer';
import { ReportService } from './report.service';
export function createReportRouter(
  service = new ReportService(new PrismaReportRepository(), new FileReportRenderer()),
): Router {
  const router = Router();
  const controller = new ReportController(service);
  router.get(
    '/export',
    validate({ query: exportReportQuerySchema }),
    asyncHandler(controller.export.bind(controller)),
  );
  return router;
}
