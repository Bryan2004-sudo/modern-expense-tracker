import compression from 'compression';
import cors from 'cors';
import express, { type RequestHandler } from 'express';
import helmet from 'helmet';
import { getEnvironment } from './config/environment';
import { createAuthenticate } from './middleware/authenticate';
import { errorHandler } from './middleware/error-handler';
import { notFound } from './middleware/not-found';
import { requestId } from './middleware/request-id';
import { createAccountRouter } from './modules/accounts/account.routes';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createBudgetRouter } from './modules/budgets/budget.routes';
import { createCategoryRouter } from './modules/categories/category.routes';
import { createCurrencyService } from './modules/currencies/currency.factory';
import {
  createCurrencyRouter,
  createExchangeRateRouter,
} from './modules/currencies/currency.routes';
import type { CurrencyServicePort } from './modules/currencies/currency.types';
import { createDashboardRouter } from './modules/dashboard/dashboard.routes';
import { createTransactionRouter } from './modules/transactions/transaction.routes';

export interface CreateAppOptions {
  authenticate?: RequestHandler;
  currencyService?: CurrencyServicePort;
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  const environment = getEnvironment();
  const currencyService = options.currencyService ?? createCurrencyService();

  app.disable('x-powered-by');
  app.use(requestId);
  app.use(helmet());
  app.use(
    cors({
      origin: environment.WEB_ORIGIN,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id'],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_request, response) => {
    response.status(200).json({
      status: 'ok',
      service: 'expense-tracker-api',
      requestId: response.locals.requestId as string,
    });
  });

  const api = express.Router();
  api.use(options.authenticate ?? createAuthenticate());
  api.use('/auth', createAuthRouter());
  api.use('/currencies', createCurrencyRouter(currencyService));
  api.use('/exchange-rates', createExchangeRateRouter(currencyService));
  api.use('/accounts', createAccountRouter(currencyService));
  api.use('/categories', createCategoryRouter());
  api.use('/budgets', createBudgetRouter());
  api.use('/transactions', createTransactionRouter(currencyService));
  api.use('/dashboard', createDashboardRouter(currencyService));
  app.use('/api/v1', api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
