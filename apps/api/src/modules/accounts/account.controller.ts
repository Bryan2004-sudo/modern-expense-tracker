import type {
  AccountIdParams,
  CreateAccountInput,
  ListAccountsQuery,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody, validatedParams, validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { AccountService } from './account.service';

export class AccountController {
  public constructor(private readonly service: AccountService) {}

  public async list(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const query = validatedQuery<ListAccountsQuery>(request);
    respond(response, 200, await this.service.list(user.id, query.includeArchived));
  }

  public async get(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<AccountIdParams>(request);
    respond(response, 200, await this.service.get(user.id, id));
  }

  public async create(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    respond(
      response,
      201,
      await this.service.create(user.id, validatedBody<CreateAccountInput>(request)),
    );
  }

  public async update(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<AccountIdParams>(request);
    respond(
      response,
      200,
      await this.service.update(user.id, id, validatedBody<UpdateAccountInput>(request)),
    );
  }

  public async delete(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<AccountIdParams>(request);
    respond(response, 200, await this.service.delete(user.id, id));
  }
}
