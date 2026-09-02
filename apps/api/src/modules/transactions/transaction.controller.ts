import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  TransactionIdParams,
  UpdateTransactionInput,
} from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody, validatedParams, validatedQuery } from '../../middleware/validate';
import { respond, respondWithPage } from '../../shared/http/respond';
import type { TransactionService } from './transaction.service';

export class TransactionController {
  public constructor(private readonly service: TransactionService) {}

  public async list(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const result = await this.service.list(user.id, validatedQuery<ListTransactionsQuery>(request));
    respondWithPage(response, result.items, result.meta);
  }

  public async get(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<TransactionIdParams>(request);
    respond(response, 200, await this.service.get(user.id, id));
  }

  public async create(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    respond(
      response,
      201,
      await this.service.create(user.id, validatedBody<CreateTransactionInput>(request)),
    );
  }

  public async update(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<TransactionIdParams>(request);
    respond(
      response,
      200,
      await this.service.update(user.id, id, validatedBody<UpdateTransactionInput>(request)),
    );
  }

  public async delete(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<TransactionIdParams>(request);
    respond(response, 200, await this.service.delete(user.id, id));
  }
}
