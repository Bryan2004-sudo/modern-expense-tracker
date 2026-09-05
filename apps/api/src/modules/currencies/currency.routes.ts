import {
  convertCurrencyQuerySchema,
  listExchangeRatesQuerySchema,
} from '@expense-tracker/contracts';
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import { asyncHandler } from '../../shared/http/async-handler';
import { CurrencyController } from './currency.controller';
import type { CurrencyServicePort } from './currency.types';

export function createCurrencyRouter(service: CurrencyServicePort): Router {
  const router = Router();
  const controller = new CurrencyController(service);

  router.get('/', asyncHandler(controller.listCurrencies.bind(controller)));
  return router;
}

export function createExchangeRateRouter(service: CurrencyServicePort): Router {
  const router = Router();
  const controller = new CurrencyController(service);

  router.get(
    '/',
    validate({ query: listExchangeRatesQuerySchema }),
    asyncHandler(controller.listRates.bind(controller)),
  );
  router.get(
    '/convert',
    validate({ query: convertCurrencyQuerySchema }),
    asyncHandler(controller.convert.bind(controller)),
  );

  return router;
}
