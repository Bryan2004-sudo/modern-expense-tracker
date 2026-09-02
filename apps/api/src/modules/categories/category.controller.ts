import type {
  CategoryIdParams,
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedBody, validatedParams, validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import type { CategoryService } from './category.service';

export class CategoryController {
  public constructor(private readonly service: CategoryService) {}

  public async list(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const query = validatedQuery<ListCategoriesQuery>(request);
    respond(response, 200, await this.service.list(user.id, query.includeArchived, query.type));
  }

  public async get(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<CategoryIdParams>(request);
    respond(response, 200, await this.service.get(user.id, id));
  }

  public async create(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    respond(
      response,
      201,
      await this.service.create(user.id, validatedBody<CreateCategoryInput>(request)),
    );
  }

  public async update(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<CategoryIdParams>(request);
    respond(
      response,
      200,
      await this.service.update(user.id, id, validatedBody<UpdateCategoryInput>(request)),
    );
  }

  public async delete(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const { id } = validatedParams<CategoryIdParams>(request);
    respond(response, 200, await this.service.delete(user.id, id));
  }
}
