import type {
  BudgetIdParams,
  CreateBudgetInput,
  ListBudgetsQuery,
  UpdateBudgetInput,
} from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody, validatedParams, validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { BudgetService } from './budget.service';

export class BudgetController {
  public constructor(private readonly service: BudgetService) {}

  public async list(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { month } = validatedQuery<ListBudgetsQuery>(request);
    respond(response, 200, await this.service.list(user, month));
  }
  public async summary(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { month } = validatedQuery<ListBudgetsQuery>(request);
    respond(response, 200, await this.service.summary(user, month));
  }
  public async get(request: Request, response: Response): Promise<void> {
    const { id } = validatedParams<BudgetIdParams>(request);
    respond(response, 200, await this.service.get(requireAuthenticatedUser(request), id));
  }
  public async create(request: Request, response: Response): Promise<void> {
    respond(
      response,
      201,
      await this.service.create(
        requireAuthenticatedUser(request),
        validatedBody<CreateBudgetInput>(request),
      ),
    );
  }
  public async update(request: Request, response: Response): Promise<void> {
    const { id } = validatedParams<BudgetIdParams>(request);
    respond(
      response,
      200,
      await this.service.update(
        requireAuthenticatedUser(request),
        id,
        validatedBody<UpdateBudgetInput>(request),
      ),
    );
  }
  public async delete(request: Request, response: Response): Promise<void> {
    const { id } = validatedParams<BudgetIdParams>(request);
    respond(response, 200, await this.service.delete(requireAuthenticatedUser(request), id));
  }
}
