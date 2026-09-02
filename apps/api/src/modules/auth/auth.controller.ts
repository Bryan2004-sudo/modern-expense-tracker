import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { respond } from '../../shared/http/respond';

export class AuthController {
  public me(request: Request, response: Response): void {
    respond(response, 200, requireAuthenticatedUser(request));
  }
}
