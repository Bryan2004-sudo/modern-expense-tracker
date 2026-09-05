import type { RequestHandler } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';
import { createCurrencyServiceMock } from './helpers/currency-service.mock';

const authenticated: RequestHandler = (req, _res, next) => {
  req.authenticatedUser = {
    id: 'd2c91b76-7dda-458e-87bb-e492eeb3e19f',
    email: 'student@example.com',
    displayName: 'Portfolio Student',
    photoUrl: null,
    baseCurrency: 'PHP',
    timeZone: 'Asia/Manila',
    createdAt: '2026-08-31T00:00:00.000Z',
  };
  next();
};

describe('currency API routes', () => {
  it('returns the supported currency catalogue', async () => {
    const currencyService = createCurrencyServiceMock();
    const response = await request(createApp({ authenticate: authenticated, currencyService })).get(
      '/api/v1/currencies',
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'PHP' }),
        expect.objectContaining({ code: 'USD' }),
      ]),
    );
    expect(currencyService.listCurrencies).toHaveBeenCalledTimes(1);
  });

  it('validates and resolves a list of official rates', async () => {
    const currencyService = createCurrencyServiceMock();
    currencyService.listRates.mockResolvedValue([
      {
        baseCurrencyCode: 'PHP',
        quoteCurrencyCode: 'USD',
        rate: '0.017500000000',
        effectiveDate: '2026-09-04',
        provider: 'FRANKFURTER',
        fetchedAt: '2026-09-04T08:00:00.000Z',
        status: 'LATEST',
      },
    ]);

    const response = await request(createApp({ authenticate: authenticated, currencyService })).get(
      '/api/v1/exchange-rates?base=php&quotes=usd',
    );

    expect(response.status).toBe(200);
    expect(currencyService.listRates).toHaveBeenCalledWith({
      base: 'PHP',
      quotes: ['USD'],
    });
    expect(response.body.data[0]).toMatchObject({
      baseCurrencyCode: 'PHP',
      quoteCurrencyCode: 'USD',
      status: 'LATEST',
    });
  });

  it('uses the authenticated user base currency for conversion previews', async () => {
    const currencyService = createCurrencyServiceMock();
    currencyService.convertForUserBase.mockResolvedValue({
      sourceAmount: '100.0000',
      sourceCurrencyCode: 'USD',
      targetAmount: '90.4762',
      targetCurrencyCode: 'EUR',
      rate: '0.904761904762',
      effectiveDate: '2026-09-04',
      provider: 'FRANKFURTER',
      status: 'LATEST',
    });

    const response = await request(createApp({ authenticate: authenticated, currencyService })).get(
      '/api/v1/exchange-rates/convert?amount=100&source=usd&target=eur',
    );

    expect(response.status).toBe(200);
    expect(currencyService.convertForUserBase).toHaveBeenCalledWith(
      '100',
      'USD',
      'EUR',
      'PHP',
      undefined,
    );
    expect(response.body.data).toMatchObject({
      sourceCurrencyCode: 'USD',
      targetCurrencyCode: 'EUR',
      targetAmount: '90.4762',
    });
  });

  it('rejects malformed currency query parameters before calling the service', async () => {
    const currencyService = createCurrencyServiceMock();
    const response = await request(createApp({ authenticate: authenticated, currencyService })).get(
      '/api/v1/exchange-rates?base=US&quotes=PHP',
    );

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(currencyService.listRates).not.toHaveBeenCalled();
  });
});
