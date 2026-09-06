import type {
  CreateRecurringTransactionInput,
  UpdateRecurringTransactionInput,
  ListRecurringTransactionsQuery,
  RecurringTransactionIdParams,
  RecurringOccurrencesQuery,
} from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody, validatedParams, validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { RecurringService } from './recurring.service';
import type { RecurringProcessor } from './recurring.processor';
export class RecurringController {
  public constructor(
    private readonly service: RecurringService,
    private readonly processor: Pick<RecurringProcessor, 'run'>,
  ) {}
  public async list(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.list(
        requireAuthenticatedUser(req).id,
        validatedQuery<ListRecurringTransactionsQuery>(req),
      ),
    );
  }
  public async get(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.get(
        requireAuthenticatedUser(req).id,
        validatedParams<RecurringTransactionIdParams>(req).id,
      ),
    );
  }
  public async create(req: Request, res: Response): Promise<void> {
    respond(
      res,
      201,
      await this.service.create(
        requireAuthenticatedUser(req).id,
        validatedBody<CreateRecurringTransactionInput>(req),
      ),
    );
  }
  public async update(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.update(
        requireAuthenticatedUser(req).id,
        validatedParams<RecurringTransactionIdParams>(req).id,
        validatedBody<UpdateRecurringTransactionInput>(req),
      ),
    );
  }
  public async pause(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.pause(
        requireAuthenticatedUser(req).id,
        validatedParams<RecurringTransactionIdParams>(req).id,
      ),
    );
  }
  public async resume(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.resume(
        requireAuthenticatedUser(req).id,
        validatedParams<RecurringTransactionIdParams>(req).id,
      ),
    );
  }
  public async stop(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.stop(
        requireAuthenticatedUser(req).id,
        validatedParams<RecurringTransactionIdParams>(req).id,
      ),
    );
  }
  public async occurrences(req: Request, res: Response): Promise<void> {
    respond(
      res,
      200,
      await this.service.occurrences(
        requireAuthenticatedUser(req).id,
        validatedParams<RecurringTransactionIdParams>(req).id,
        validatedQuery<RecurringOccurrencesQuery>(req),
      ),
    );
  }
  public async run(req: Request, res: Response): Promise<void> {
    respond(res, 200, await this.processor.run(requireAuthenticatedUser(req).id));
  }
}
