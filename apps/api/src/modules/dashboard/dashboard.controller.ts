import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { respond } from '../../shared/http/respond';
import type { DashboardService } from './dashboard.service';

export class DashboardController {
  public constructor(private readonly service: DashboardService) {}

  public async summary(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    respond(response, 200, await this.service.summary(user.id, user.baseCurrency));
  }
}
