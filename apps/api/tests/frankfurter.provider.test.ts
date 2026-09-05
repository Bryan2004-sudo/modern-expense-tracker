import type { ProviderRateRequest } from '../src/infrastructure/currency/exchange-rate-provider';
import {
  FRANKFURTER_PROVIDER_NAME,
  FrankfurterExchangeRateProvider,
} from '../src/infrastructure/currency/frankfurter.provider';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createProvider(fetchImplementation: typeof fetch) {
  return new FrankfurterExchangeRateProvider({
    baseUrl: 'https://api.frankfurter.dev/v2/',
    timeoutMs: 8000,
    fetchImplementation,
  });
}

describe('FrankfurterExchangeRateProvider', () => {
  it('normalizes, deduplicates, and sorts the official currency catalogue', async () => {
    const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    fetchMock.mockResolvedValue(
      jsonResponse([
        { iso_code: 'usd', name: 'United States Dollar', symbol: '$' },
        { iso_code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
        { iso_code: 'USD', name: 'US Dollar', symbol: '$' },
      ]),
    );

    await expect(createProvider(fetchMock).listCurrencies()).resolves.toEqual([
      { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
      { code: 'USD', name: 'US Dollar', symbol: '$' },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.frankfurter.dev/v2/currencies',
      expect.objectContaining({ headers: { Accept: 'application/json' } }),
    );
  });

  it('requests and parses a historical directional rate', async () => {
    const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    fetchMock.mockResolvedValue(
      jsonResponse({ date: '2026-09-02', base: 'USD', quote: 'PHP', rate: 57.125 }),
    );
    const request: ProviderRateRequest = {
      baseCurrencyCode: 'usd',
      quoteCurrencyCode: 'php',
      effectiveOn: new Date('2026-09-02T00:00:00.000Z'),
    };

    await expect(createProvider(fetchMock).getRate(request)).resolves.toEqual({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'PHP',
      rate: '57.125000000000',
      effectiveDate: new Date('2026-09-02T00:00:00.000Z'),
      provider: FRANKFURTER_PROVIDER_NAME,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.frankfurter.dev/v2/rate/USD/PHP?date=2026-09-02',
      expect.any(Object),
    );
  });

  it('classifies a missing rate as NOT_FOUND', async () => {
    const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    fetchMock.mockResolvedValue(jsonResponse({ message: 'No rate found.' }, 404));

    await expect(
      createProvider(fetchMock).getRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'PHP',
      }),
    ).rejects.toMatchObject({
      kind: 'NOT_FOUND',
      message: 'No rate found.',
    });
  });

  it('rejects a successful response for the wrong currency pair', async () => {
    const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    fetchMock.mockResolvedValue(
      jsonResponse({ date: '2026-09-04', base: 'EUR', quote: 'PHP', rate: 65 }),
    );

    await expect(
      createProvider(fetchMock).getRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'PHP',
      }),
    ).rejects.toMatchObject({
      kind: 'INVALID_RESPONSE',
    });
  });

  it('classifies invalid successful JSON as an invalid provider response', async () => {
    const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    fetchMock.mockResolvedValue(jsonResponse({ date: 'not-a-date' }));

    await expect(
      createProvider(fetchMock).getRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'PHP',
      }),
    ).rejects.toMatchObject({
      kind: 'INVALID_RESPONSE',
    });
  });
});
