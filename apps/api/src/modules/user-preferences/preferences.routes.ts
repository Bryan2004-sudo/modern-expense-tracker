import { updateUserPreferencesSchema, emptyActionSchema } from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import type { CurrencyServicePort } from '../currencies/currency.types';
import { PreferencesController } from './preferences.controller';
import { PrismaPreferencesRepository } from './preferences.repository';
import { PreferencesService } from './preferences.service';
export function createPreferencesRouter(
  currency: CurrencyServicePort,
  service = new PreferencesService(new PrismaPreferencesRepository(), currency),
): Router {
  const router = Router();
  const c = new PreferencesController(service);
  router.get(
    '/me/preferences',
    validate({ query: emptyActionSchema }),
    asyncHandler(c.get.bind(c)),
  );
  router.patch(
    '/me/preferences',
    validate({ body: updateUserPreferencesSchema }),
    asyncHandler(c.update.bind(c)),
  );
  return router;
}
