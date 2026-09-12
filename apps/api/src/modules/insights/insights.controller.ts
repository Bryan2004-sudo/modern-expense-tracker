import type { Request, Response } from 'express';
import type { InsightsQuery } from '@expense-tracker/contracts';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { InsightsService } from './insights.service';
export class InsightsController {
  public constructor(private readonly service: InsightsService) {}
  public async overview(request: Request, response: Response): Promise<void> {
    response.setHeader('Cache-Control', 'private, no-store');
    respond(
      response,
      200,
      await this.service.overview(
        requireAuthenticatedUser(request),
        validatedQuery<InsightsQuery>(request),
      ),
    );
  }
}
