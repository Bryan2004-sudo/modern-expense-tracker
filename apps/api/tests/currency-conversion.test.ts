import {
  createIdentityConversion,
  convertCurrency,
  normalizeCurrencyCode,
  normalizeExchangeRate,
  normalizePositiveMoney,
} from '../src/shared/currency/currency-conversion';
describe('currency conversion utilities', () => {
  it('converts a source amount using a directional exchange rate', () => {
    const result = convertCurrency({
      sourceAmount: '100',
      sourceCurrencyCode: 'usd',
      targetCurrencyCode: 'php',
      rate: '57.2',
      effectiveOn: new Date('2026-09-02T00:00:00.000Z'),
      provider: 'OFFICIAL_REFERENCE',
    });

    expect(result).toMatchObject({
      sourceAmount: '100.0000',
      sourceCurrencyCode: 'USD',
      targetAmount: '5720.0000',
      targetCurrencyCode: 'PHP',
      rate: '57.200000000000',
      provider: 'OFFICIAL_REFERENCE',
    });
  });

  it('creates an identity snapshot without changing the historical amount', () => {
    const result = createIdentityConversion(
      '1234.56789',
      'PHP',
      new Date('2026-09-02T00:00:00.000Z'),
    );

    expect(result.sourceAmount).toBe('1234.5679');
    expect(result.targetAmount).toBe('1234.5679');
    expect(result.rate).toBe('1.000000000000');
    expect(result.provider).toBe('IDENTITY');
  });

  it('rounds converted money to four decimal places using half-up rounding', () => {
    const result = convertCurrency({
      sourceAmount: '1.0000',
      sourceCurrencyCode: 'USD',
      targetCurrencyCode: 'PHP',
      rate: '1.23445',
      effectiveOn: new Date('2026-09-02T00:00:00.000Z'),
      provider: 'TEST',
    });

    expect(result.targetAmount).toBe('1.2345');
  });

  it('rejects invalid currency codes and non-positive amounts or rates', () => {
    expect(() => normalizeCurrencyCode('US')).toThrow(RangeError);

    expect(() => normalizePositiveMoney('0')).toThrow(RangeError);
    expect(() => normalizePositiveMoney('-1')).toThrow(RangeError);

    expect(() => normalizeExchangeRate('0')).toThrow(RangeError);
    expect(() => normalizeExchangeRate('-1')).toThrow(RangeError);
  });
});
