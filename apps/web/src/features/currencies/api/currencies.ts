import type {
  CurrencyConversionDto,
  CurrencyDto,
  ExchangeRateDto,
} from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';

export interface CurrencyConversionRequest {
  amount: string;
  source: string;
  target: string;
  effectiveOn?: string;
}

export interface ExchangeRateListRequest {
  base: string;
  quotes: string[];
  effectiveOn?: string;
}

export function listCurrencies(): Promise<CurrencyDto[]> {
  return apiRequest('/currencies');
}

export function listExchangeRates(input: ExchangeRateListRequest): Promise<ExchangeRateDto[]> {
  return apiRequest(
    `/exchange-rates${queryString({
      base: input.base,
      quotes: input.quotes.join(','),
      effectiveOn: input.effectiveOn,
    })}`,
  );
}

export function convertCurrency(input: CurrencyConversionRequest): Promise<CurrencyConversionDto> {
  return apiRequest(
    `/exchange-rates/convert${queryString({
      amount: input.amount,
      source: input.source,
      target: input.target,
      effectiveOn: input.effectiveOn,
    })}`,
  );
}
