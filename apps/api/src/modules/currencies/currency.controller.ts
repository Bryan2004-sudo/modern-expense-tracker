import type { ConvertCurrencyQuery, ListExchangeRatesQuery } from '@expense-tracker/contracts';
import type { Request, Response } from 'express';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedQuery } from '../../middleware/validate';
import { respond } from '../../shared/http/respond';
import { fromIsoDate } from '../../shared/utils/date';
import type { CurrencyServicePort } from './currency.types';

export class CurrencyController {
  public constructor(private readonly service: CurrencyServicePort) {}

  public async listCurrencies(_request: Request, response: Response): Promise<void> {
    respond(response, 200, await this.service.listCurrencies());
  }

  public async listRates(request: Request, response: Response): Promise<void> {
    respond(
      response,
      200,
      await this.service.listRates(validatedQuery<ListExchangeRatesQuery>(request)),
    );
  }

  public async convert(request: Request, response: Response): Promise<void> {
    const user = requireAuthenticatedUser(request);
    const query = validatedQuery<ConvertCurrencyQuery>(request);

    respond(
      response,
      200,
      await this.service.convertForUserBase(
        query.amount,
        query.source,
        query.target,
        user.baseCurrency,
        query.effectiveOn ? fromIsoDate(query.effectiveOn) : undefined,
      ),
    );
  }
}
