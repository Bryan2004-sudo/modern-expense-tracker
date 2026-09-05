import type {
  ExchangeRateProvider,
  ProviderExchangeRate,
} from '../src/infrastructure/currency/exchange-rate-provider';
import { FALLBACK_CURRENCIES } from '../src/infrastructure/currency/fallback-currencies';
import { CurrencyService } from '../src/modules/currencies/currency.service';
import type { ExchangeRateRepository } from '../src/modules/currencies/exchange-rate.repository';
import type { ExchangeRateRecord } from '../src/modules/currencies/currency.types';

const now = new Date('2026-09-04T12:00:00.000Z');
const providerName = 'FRANKFURTER';

function providerRate(overrides: Partial<ProviderExchangeRate> = {}): ProviderExchangeRate {
  return {
    baseCurrencyCode: 'USD',
    quoteCurrencyCode: 'PHP',
    rate: '57.000000000000',
    effectiveDate: new Date('2026-09-04T00:00:00.000Z'),
    provider: providerName,
    ...overrides,
  };
}

function rateRecord(overrides: Partial<ExchangeRateRecord> = {}): ExchangeRateRecord {
  return {
    id: '49a271ad-2892-4bc2-a70c-fb67767d45ff',
    fetchedAt: new Date('2026-09-04T08:00:00.000Z'),
    ...providerRate(),
    ...overrides,
  };
}

function repository(): jest.Mocked<ExchangeRateRepository> {
  const mockedRepository: jest.Mocked<ExchangeRateRepository> = {
    findExact: jest.fn(),
    findLatest: jest.fn(),
    findOnOrBefore: jest.fn(),
    upsert: jest.fn(),
  };

  // Match the real repository: a missing row is null, never undefined.
  // Each test gets fresh mocks and may override these defaults as needed.
  mockedRepository.findExact.mockResolvedValue(null);
  mockedRepository.findLatest.mockResolvedValue(null);
  mockedRepository.findOnOrBefore.mockResolvedValue(null);

  return mockedRepository;
}

function provider(): jest.Mocked<ExchangeRateProvider> {
  return {
    name: providerName,
    listCurrencies: jest.fn(),
    getRate: jest.fn(),
  };
}

function service(
  rateRepository: ExchangeRateRepository,
  rateProvider: ExchangeRateProvider,
): CurrencyService {
  return new CurrencyService(rateRepository, rateProvider, {
    cacheTtlMs: 12 * 60 * 60_000,
    staleAfterDays: 7,
    currencyListCacheTtlMs: 24 * 60 * 60_000,
    now: () => new Date(now),
  });
}

describe('CurrencyService', () => {
  it('defaults missing cache lookups to null', async () => {
    const rates = repository();
    const date = new Date('2026-09-03T00:00:00.000Z');

    await expect(rates.findLatest('USD', 'PHP', providerName)).resolves.toBeNull();
    await expect(rates.findLatest('EUR', 'PHP', providerName)).resolves.toBeNull();
    await expect(rates.findExact('USD', 'PHP', date, providerName)).resolves.toBeNull();
    await expect(rates.findOnOrBefore('USD', 'PHP', date, providerName)).resolves.toBeNull();
  });

  it('uses an identity rate without reading the cache or calling the provider', async () => {
    const rates = repository();
    const official = provider();

    const result = await service(rates, official).getRate('php', 'PHP');

    expect(result).toMatchObject({
      baseCurrencyCode: 'PHP',
      quoteCurrencyCode: 'PHP',
      rate: '1.000000000000',
      provider: 'IDENTITY',
      status: 'LATEST',
    });
    expect(rates.findLatest).not.toHaveBeenCalled();
    expect(official.getRate).not.toHaveBeenCalled();
  });

  it('fetches and stores the latest official rate when no cache exists', async () => {
    const rates = repository();
    const official = provider();
    const fetched = providerRate();
    rates.findLatest.mockResolvedValue(null);
    official.getRate.mockResolvedValue(fetched);
    rates.upsert.mockResolvedValue(rateRecord());

    const result = await service(rates, official).getRate('usd', 'php');

    expect(official.getRate).toHaveBeenCalledWith({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'PHP',
    });
    expect(rates.upsert).toHaveBeenCalledWith({ ...fetched, fetchedAt: now });
    expect(result).toMatchObject({
      rate: '57.000000000000',
      provider: providerName,
      status: 'LATEST',
    });
  });

  it('uses a recently fetched PostgreSQL rate without calling the provider again', async () => {
    const rates = repository();
    const official = provider();
    rates.findLatest.mockResolvedValue(rateRecord());

    const result = await service(rates, official).getRate('USD', 'PHP');

    expect(result.status).toBe('CACHED');
    expect(official.getRate).not.toHaveBeenCalled();
    expect(rates.upsert).not.toHaveBeenCalled();
  });

  it('reuses a provider result in memory when the latest official date is before today', async () => {
    const rates = repository();
    const official = provider();
    const current = providerRate({
      effectiveDate: new Date('2026-09-03T00:00:00.000Z'),
    });
    rates.findLatest.mockResolvedValue(null);
    official.getRate.mockResolvedValue(current);
    rates.upsert.mockResolvedValue(
      rateRecord({ effectiveDate: current.effectiveDate, fetchedAt: now }),
    );
    const currencyService = service(rates, official);

    const first = await currencyService.getRate('USD', 'PHP');
    const second = await currencyService.getRate('USD', 'PHP');

    expect(first.status).toBe('LATEST');
    expect(second.status).toBe('CACHED');
    expect(official.getRate).toHaveBeenCalledTimes(1);
    expect(rates.findLatest).toHaveBeenCalledTimes(1);
  });

  it('does not mistake a freshly fetched historical row for the latest current rate', async () => {
    const rates = repository();
    const official = provider();
    const current = providerRate();

    rates.findLatest.mockResolvedValue(
      rateRecord({
        effectiveDate: new Date('2026-09-01T00:00:00.000Z'),
        fetchedAt: new Date('2026-09-04T11:55:00.000Z'),
      }),
    );
    official.getRate.mockResolvedValue(current);
    rates.upsert.mockResolvedValue(rateRecord());

    const result = await service(rates, official).getRate('USD', 'PHP');

    expect(official.getRate).toHaveBeenCalledWith({
      baseCurrencyCode: 'USD',
      quoteCurrencyCode: 'PHP',
    });
    expect(rates.upsert).toHaveBeenCalledWith({ ...current, fetchedAt: now });
    expect(result.status).toBe('LATEST');
  });

  it('uses a recent cached official date during an outage without calling it stale', async () => {
    const rates = repository();
    const official = provider();
    rates.findLatest.mockResolvedValue(
      rateRecord({
        effectiveDate: new Date('2026-09-01T00:00:00.000Z'),
        fetchedAt: new Date('2026-09-03T00:00:00.000Z'),
      }),
    );
    official.getRate.mockRejectedValue(new Error('provider offline'));

    const result = await service(rates, official).getRate('USD', 'PHP');

    expect(result.status).toBe('CACHED');
  });

  it('marks an old cached rate stale during an outage', async () => {
    const rates = repository();
    const official = provider();
    rates.findLatest.mockResolvedValue(
      rateRecord({
        effectiveDate: new Date('2026-08-20T00:00:00.000Z'),
        fetchedAt: new Date('2026-08-20T08:00:00.000Z'),
      }),
    );
    official.getRate.mockRejectedValue(new Error('provider offline'));

    const result = await service(rates, official).getRate('USD', 'PHP');

    expect(result.status).toBe('STALE');
    expect(result.rate).toBe('57.000000000000');
  });

  it('rejects a future-dated latest provider response', async () => {
    const rates = repository();
    const official = provider();
    rates.findLatest.mockResolvedValue(null);
    official.getRate.mockResolvedValue(
      providerRate({ effectiveDate: new Date('2026-09-05T00:00:00.000Z') }),
    );

    await expect(service(rates, official).getRate('USD', 'PHP')).rejects.toMatchObject({
      code: 'INVALID_EXCHANGE_RATE_DATE',
      statusCode: 502,
    });
    expect(rates.upsert).not.toHaveBeenCalled();
  });

  it('returns a clear service error when neither an official nor cached rate exists', async () => {
    const rates = repository();
    const official = provider();
    rates.findLatest.mockResolvedValue(null);
    official.getRate.mockRejectedValue(new Error('provider offline'));

    await expect(service(rates, official).getRate('USD', 'PHP')).rejects.toMatchObject({
      code: 'EXCHANGE_RATE_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('does not misreport a database write failure as a provider outage', async () => {
    const rates = repository();
    const official = provider();
    rates.findLatest.mockResolvedValue(null);
    official.getRate.mockResolvedValue(providerRate());
    rates.upsert.mockRejectedValue(new Error('database unavailable'));

    await expect(service(rates, official).getRate('USD', 'PHP')).rejects.toThrow(
      'database unavailable',
    );
  });

  it('preserves the exact native amount for a same-currency foreign transfer', async () => {
    const rates = repository();
    const official = provider();
    const effectiveDate = new Date('2026-09-02T00:00:00.000Z');
    rates.findExact.mockResolvedValue(null);
    rates.upsert.mockImplementation(async (input) =>
      rateRecord({ ...input, id: `${input.baseCurrencyCode}-${input.quoteCurrencyCode}` }),
    );
    official.getRate.mockResolvedValue(
      providerRate({
        baseCurrencyCode: 'USD',
        quoteCurrencyCode: 'PHP',
        rate: '57.123456789012',
        effectiveDate,
      }),
    );

    const result = await service(rates, official).createTransactionSnapshot({
      amount: '100.1234',
      sourceCurrencyCode: 'USD',
      destinationCurrencyCode: 'USD',
      baseCurrencyCode: 'PHP',
      effectiveOn: effectiveDate,
    });

    expect(result.destinationAmount).toBe('100.1234');
    expect(result.destinationBaseAmount).toBe(result.baseAmount);
  });

  it('creates an aligned historical snapshot for a cross-currency transfer', async () => {
    const rates = repository();
    const official = provider();
    const effectiveDate = new Date('2026-09-02T00:00:00.000Z');
    rates.findExact.mockResolvedValue(null);
    rates.upsert.mockImplementation(async (input) =>
      rateRecord({
        ...input,
        id: `${input.baseCurrencyCode}-${input.quoteCurrencyCode}`,
      }),
    );
    official.getRate.mockImplementation(async (request) =>
      providerRate({
        baseCurrencyCode: request.baseCurrencyCode,
        quoteCurrencyCode: request.quoteCurrencyCode,
        rate: request.baseCurrencyCode === 'USD' ? '57.000000000000' : '63.000000000000',
        effectiveDate,
      }),
    );

    const result = await service(rates, official).createTransactionSnapshot({
      amount: '100',
      sourceCurrencyCode: 'USD',
      destinationCurrencyCode: 'EUR',
      baseCurrencyCode: 'PHP',
      effectiveOn: effectiveDate,
    });

    expect(result).toMatchObject({
      amount: '100.0000',
      currencyCode: 'USD',
      baseCurrencyCode: 'PHP',
      exchangeRateToBase: '57.000000000000',
      baseAmount: '5700.0000',
      destinationAmount: '90.4762',
      destinationCurrencyCode: 'EUR',
      destinationExchangeRateToBase: '63.000000000000',
      destinationBaseAmount: '5700.0000',
      exchangeRateProvider: providerName,
    });
  });

  it('uses one aligned official date when currency datasets initially differ', async () => {
    const rates = repository();
    const official = provider();
    rates.findExact.mockResolvedValue(null);
    rates.findLatest.mockResolvedValue(null);
    rates.upsert.mockImplementation(async (input) =>
      rateRecord({
        ...input,
        id: `${input.baseCurrencyCode}-${input.effectiveDate.toISOString()}`,
      }),
    );
    official.getRate.mockImplementation(async (request) => {
      const requested = request.effectiveOn?.toISOString().slice(0, 10);
      const date =
        requested === '2026-09-03'
          ? new Date('2026-09-03T00:00:00.000Z')
          : request.baseCurrencyCode === 'USD'
            ? new Date('2026-09-04T00:00:00.000Z')
            : new Date('2026-09-03T00:00:00.000Z');

      return providerRate({
        baseCurrencyCode: request.baseCurrencyCode,
        quoteCurrencyCode: request.quoteCurrencyCode,
        effectiveDate: date,
      });
    });

    const result = await service(rates, official).createTransactionSnapshot({
      amount: '100',
      sourceCurrencyCode: 'USD',
      destinationCurrencyCode: 'EUR',
      baseCurrencyCode: 'PHP',
      effectiveOn: now,
    });

    expect(rates.findLatest).toHaveBeenCalledWith('USD', 'PHP', providerName);
    expect(rates.findLatest).toHaveBeenCalledWith('EUR', 'PHP', providerName);
    expect(result.exchangeRateEffectiveOn).toEqual(new Date('2026-09-03T00:00:00.000Z'));
    expect(official.getRate).toHaveBeenCalledWith(
      expect.objectContaining({ effectiveOn: new Date('2026-09-03T00:00:00.000Z') }),
    );
  });

  it('uses and temporarily caches the curated catalogue when the provider is unavailable', async () => {
    const rates = repository();
    const official = provider();
    official.listCurrencies.mockRejectedValue(new Error('provider offline'));
    const currencyService = service(rates, official);

    const first = await currencyService.listCurrencies();
    const second = await currencyService.listCurrencies();

    expect(first).toEqual(FALLBACK_CURRENCIES);
    expect(second).toEqual(FALLBACK_CURRENCIES);
    expect(first.some((currency) => currency.code === 'PHP')).toBe(true);
    expect(first.some((currency) => currency.code === 'USD')).toBe(true);
    expect(official.listCurrencies).toHaveBeenCalledTimes(1);
  });
});
