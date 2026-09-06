import type {
  CreateSavingsGoalInput,
  UpdateSavingsGoalInput,
  CreateSavingsContributionInput,
  LinkSavingsTransferInput,
  ListSavingsGoalsQuery,
  SavingsHistoryQuery,
  SavingsGoalIdParams,
  SavingsContributionIdParams,
} from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody, validatedParams, validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { SavingsService } from './savings.service';
export class SavingsController {
  public constructor(private readonly service: SavingsService) {}
  public async list(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.list(
        requireAuthenticatedUser(req),
        validatedQuery<ListSavingsGoalsQuery>(req).includeArchived,
      ),
    );
  }
  public async get(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.get(
        requireAuthenticatedUser(req),
        validatedParams<SavingsGoalIdParams>(req).id,
      ),
    );
  }
  public async create(req: Request, res: Response): Promise<void> {
    respond(
      res,
      201,
      await this.service.create(
        requireAuthenticatedUser(req),
        validatedBody<CreateSavingsGoalInput>(req),
      ),
    );
  }
  public async update(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.update(
        requireAuthenticatedUser(req),
        validatedParams<SavingsGoalIdParams>(req).id,
        validatedBody<UpdateSavingsGoalInput>(req),
      ),
    );
  }
  public async archive(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.archive(
        requireAuthenticatedUser(req),
        validatedParams<SavingsGoalIdParams>(req).id,
      ),
    );
  }
  public async history(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.history(
        requireAuthenticatedUser(req),
        validatedParams<SavingsGoalIdParams>(req).id,
        validatedQuery<SavingsHistoryQuery>(req),
      ),
    );
  }
  public async contribute(req: Request, res: Response): Promise<void> {
    respond(
      res,
      201,
      await this.service.contribute(
        requireAuthenticatedUser(req),
        validatedParams<SavingsGoalIdParams>(req).id,
        validatedBody<CreateSavingsContributionInput>(req),
      ),
    );
  }
  public async link(req: Request, res: Response): Promise<void> {
    respond(
      res,
      201,
      await this.service.linkTransfer(
        requireAuthenticatedUser(req),
        validatedParams<SavingsGoalIdParams>(req).id,
        validatedBody<LinkSavingsTransferInput>(req).transactionId,
      ),
    );
  }
  public async remove(req: Request, res: Response): Promise<void> {
    const params = validatedParams<SavingsContributionIdParams>(req);
    respond(
      res,
      200,
      await this.service.remove(requireAuthenticatedUser(req), params.id, params.contributionId),
    );
  }
  public async eligible(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.eligibleTransfers(
        requireAuthenticatedUser(req),
        validatedQuery<SavingsHistoryQuery>(req),
      ),
    );
  }
}
