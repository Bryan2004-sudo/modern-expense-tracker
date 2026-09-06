import type { AnalyticsPeriodQuery } from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { AnalyticsService } from './analytics.service';
export class AnalyticsController {
  public constructor(private readonly service: AnalyticsService) {}
  public async overview(request: Request, response: Response): Promise<void> {
    respond(
      response,
      200,
      await this.service.overview(
        requireAuthenticatedUser(request),
        validatedQuery<AnalyticsPeriodQuery>(request),
      ),
    );
  }
}
