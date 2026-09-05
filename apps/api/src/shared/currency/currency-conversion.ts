import Decimal from 'decimal.js';

export const MONEY_DECIMAL_PLACES = 4;
export const EXCHANGE_RATE_DECIMAL_PLACES = 12;
export const IDENTITY_EXCHANGE_RATE_PROVIDER = 'IDENTITY';

const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;

export interface CurrencyConversionInput {
  sourceAmount: string;
  sourceCurrencyCode: string;
  targetCurrencyCode: string;
  rate: string;
  effectiveOn: Date;
  provider: string;
}

export interface CurrencyConversionResult {
  sourceAmount: string;
  sourceCurrencyCode: string;
  targetAmount: string;
  targetCurrencyCode: string;
  rate: string;
  effectiveOn: Date;
  provider: string;
}

export function normalizeCurrencyCode(value: string): string {
  const normalized = value.trim().toUpperCase();
  if (!CURRENCY_CODE_PATTERN.test(normalized)) {
    throw new RangeError('Currency codes must contain exactly three letters.');
  }
  return normalized;
}

export function normalizeMoney(value: string): string {
  const amount = new Decimal(value);
  if (!amount.isFinite()) throw new RangeError('Money amount must be finite.');

  return amount
    .toDecimalPlaces(MONEY_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
    .toFixed(MONEY_DECIMAL_PLACES);
}

export function normalizePositiveMoney(value: string): string {
  const amount = new Decimal(value);
  if (!amount.isFinite() || amount.lessThanOrEqualTo(0)) {
    throw new RangeError('Money amount must be greater than zero.');
  }

  return amount
    .toDecimalPlaces(MONEY_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
    .toFixed(MONEY_DECIMAL_PLACES);
}

export function normalizeExchangeRate(value: string): string {
  const rate = new Decimal(value);
  if (!rate.isFinite() || rate.lessThanOrEqualTo(0)) {
    throw new RangeError('Exchange rate must be greater than zero.');
  }

  return rate
    .toDecimalPlaces(EXCHANGE_RATE_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
    .toFixed(EXCHANGE_RATE_DECIMAL_PLACES);
}

/**
 * Applies a directional rate where 1 source unit equals `rate` target units.
 * Signed values are accepted because credit-card balances are stored as debt.
 */
export function applyExchangeRate(amount: string, rate: string): string {
  return new Decimal(normalizeMoney(amount))
    .times(normalizeExchangeRate(rate))
    .toDecimalPlaces(MONEY_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
    .toFixed(MONEY_DECIMAL_PLACES);
}

/**
 * Reverses a target-to-base rate. This is used for cross-currency transfers:
 * base value ÷ destination-to-base rate = destination account amount.
 */
export function divideByExchangeRate(amount: string, rate: string): string {
  return new Decimal(normalizeMoney(amount))
    .dividedBy(normalizeExchangeRate(rate))
    .toDecimalPlaces(MONEY_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
    .toFixed(MONEY_DECIMAL_PLACES);
}

/**
 * Converts a positive amount and preserves the metadata that must be stored
 * beside historical transactions.
 */
export function convertCurrency(input: CurrencyConversionInput): CurrencyConversionResult {
  const sourceCurrencyCode = normalizeCurrencyCode(input.sourceCurrencyCode);
  const targetCurrencyCode = normalizeCurrencyCode(input.targetCurrencyCode);
  const sourceAmount = normalizePositiveMoney(input.sourceAmount);
  const rate = normalizeExchangeRate(input.rate);
  const provider = input.provider.trim();

  if (!provider) throw new RangeError('Exchange-rate provider is required.');
  if (Number.isNaN(input.effectiveOn.getTime())) {
    throw new RangeError('Exchange-rate effective date is invalid.');
  }

  return {
    sourceAmount,
    sourceCurrencyCode,
    targetAmount: applyExchangeRate(sourceAmount, rate),
    targetCurrencyCode,
    rate,
    effectiveOn: new Date(input.effectiveOn.getTime()),
    provider,
  };
}

export function createIdentityConversion(
  amount: string,
  currencyCode: string,
  effectiveOn: Date,
): CurrencyConversionResult {
  return convertCurrency({
    sourceAmount: amount,
    sourceCurrencyCode: currencyCode,
    targetCurrencyCode: currencyCode,
    rate: '1',
    effectiveOn,
    provider: IDENTITY_EXCHANGE_RATE_PROVIDER,
  });
}
