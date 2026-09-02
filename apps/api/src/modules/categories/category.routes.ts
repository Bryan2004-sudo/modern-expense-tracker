import {
  categoryIdParamsSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { CategoryController } from './category.controller';
import { PrismaCategoryRepository } from './category.repository';
import { CategoryService } from './category.service';

export function createCategoryRouter(): Router {
  const router = Router();
  const controller = new CategoryController(new CategoryService(new PrismaCategoryRepository()));

  router.get(
    '/',
    validate({ query: listCategoriesQuerySchema }),
    asyncHandler(controller.list.bind(controller)),
  );
  router.get(
    '/:id',
    validate({ params: categoryIdParamsSchema }),
    asyncHandler(controller.get.bind(controller)),
  );
  router.post(
    '/',
    validate({ body: createCategorySchema }),
    asyncHandler(controller.create.bind(controller)),
  );
  router.patch(
    '/:id',
    validate({ params: categoryIdParamsSchema, body: updateCategorySchema }),
    asyncHandler(controller.update.bind(controller)),
  );
  router.delete(
    '/:id',
    validate({ params: categoryIdParamsSchema }),
    asyncHandler(controller.delete.bind(controller)),
  );

  return router;
}
