import type { CurrencyServicePort } from '../../src/modules/currencies/currency.types';

const effectiveDate = new Date('2026-09-04T00:00:00.000Z');
const fetchedAt = new Date('2026-09-04T08:00:00.000Z');

export function createCurrencyServiceMock(): jest.Mocked<CurrencyServicePort> {
  return {
    listCurrencies: jest.fn().mockResolvedValue([
      { code: 'PHP', name: 'Philippine Peso', symbol: '₱' },
      { code: 'USD', name: 'United States Dollar', symbol: '$' },
      { code: 'EUR', name: 'Euro', symbol: '€' },
    ]),
    assertSupportedCurrency: jest.fn(async (currencyCode: string) => currencyCode.toUpperCase()),
    listRates: jest.fn().mockResolvedValue([]),
    getRate: jest.fn(async (source: string, target: string) => ({
      baseCurrencyCode: source,
      quoteCurrencyCode: target,
      rate: source === target ? '1.000000000000' : '57.000000000000',
      effectiveDate,
      provider: source === target ? 'IDENTITY' : 'FRANKFURTER',
      fetchedAt,
      status: 'LATEST' as const,
    })),
    convertSigned: jest.fn(async (amount: string, source: string, target: string) => ({
      sourceAmount: Number(amount).toFixed(4),
      sourceCurrencyCode: source,
      targetAmount: Number(amount).toFixed(4),
      targetCurrencyCode: target,
      rate: '1.000000000000',
      effectiveDate,
      provider: 'IDENTITY',
      fetchedAt,
      status: 'LATEST' as const,
    })),
    convertForUserBase: jest.fn(
      async (
        amount: string,
        source: string,
        target: string,
        _userBaseCurrencyCode: string,
        _effectiveOn?: Date,
      ) => ({
        sourceAmount: Number(amount).toFixed(4),
        sourceCurrencyCode: source,
        targetAmount: Number(amount).toFixed(4),
        targetCurrencyCode: target,
        rate: '1.000000000000',
        effectiveDate: '2026-09-04',
        provider: 'IDENTITY',
        status: 'LATEST' as const,
      }),
    ),
    createTransactionSnapshot: jest.fn(async (input) => ({
      amount: Number(input.amount).toFixed(4),
      currencyCode: input.sourceCurrencyCode,
      baseCurrencyCode: input.baseCurrencyCode,
      exchangeRateToBase: '1.000000000000',
      baseAmount: Number(input.amount).toFixed(4),
      exchangeRateEffectiveOn: effectiveDate,
      exchangeRateProvider: 'IDENTITY',
      exchangeRateStatus: 'LATEST' as const,
      destinationAmount: input.destinationCurrencyCode ? Number(input.amount).toFixed(4) : null,
      destinationCurrencyCode: input.destinationCurrencyCode ?? null,
      destinationExchangeRateToBase: input.destinationCurrencyCode ? '1.000000000000' : null,
      destinationBaseAmount: input.destinationCurrencyCode ? Number(input.amount).toFixed(4) : null,
      destinationExchangeRateStatus: input.destinationCurrencyCode ? ('LATEST' as const) : null,
      conversionProvider: 'IDENTITY',
      conversionStatus: 'LATEST' as const,
    })),
  };
}
