import type { UpdateUserPreferencesInput } from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { PreferencesService } from './preferences.service';
export class PreferencesController {
  public constructor(private readonly service: PreferencesService) {}
  public async get(req: Request, res: Response): Promise<void> {
    respond(res, 200, await this.service.get(requireAuthenticatedUser(req).id));
  }
  public async update(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.update(
        requireAuthenticatedUser(req).id,
        validatedBody<UpdateUserPreferencesInput>(req),
      ),
    );
  }
}
