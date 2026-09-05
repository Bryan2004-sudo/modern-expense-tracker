import { z } from 'zod';
import {
  currencyCodeSchema,
  isoDateSchema,
  positiveMoneySchema,
  positiveRateSchema,
} from './common';

export const EXCHANGE_RATE_STATUSES = ['LATEST', 'CACHED', 'STALE'] as const;
export const exchangeRateStatusSchema = z.enum(EXCHANGE_RATE_STATUSES);
export type ExchangeRateStatus = z.infer<typeof exchangeRateStatusSchema>;

const quoteCurrenciesSchema = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return value;
}, z.array(currencyCodeSchema).min(1).max(20));

export const listExchangeRatesQuerySchema = z.object({
  base: currencyCodeSchema,
  quotes: quoteCurrenciesSchema,
  effectiveOn: isoDateSchema.optional(),
});
export type ListExchangeRatesQuery = z.infer<typeof listExchangeRatesQuerySchema>;

export const convertCurrencyQuerySchema = z.object({
  amount: positiveMoneySchema,
  source: currencyCodeSchema,
  target: currencyCodeSchema,
  effectiveOn: isoDateSchema.optional(),
});
export type ConvertCurrencyQuery = z.infer<typeof convertCurrencyQuerySchema>;

export interface CurrencyDto {
  code: string;
  name: string;
  symbol: string | null;
}

export interface ExchangeRateDto {
  baseCurrencyCode: string;
  quoteCurrencyCode: string;
  rate: string;
  effectiveDate: string;
  provider: string;
  fetchedAt: string;
  status: ExchangeRateStatus;
}

export interface CurrencyConversionDto {
  sourceAmount: string;
  sourceCurrencyCode: string;
  targetAmount: string;
  targetCurrencyCode: string;
  rate: string;
  effectiveDate: string;
  provider: string;
  status: ExchangeRateStatus;
}

export const exchangeRateValueSchema = positiveRateSchema;
