'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/features/shared/query-keys';
import { convertCurrency, listCurrencies } from '../api/currencies';
import type { CurrencyConversionRequest } from '../api/currencies';

const VALID_AMOUNT_PATTERN = /^\d{1,15}(?:\.\d{1,4})?$/;

export function useCurrencies() {
  return useQuery({
    queryKey: queryKeys.currencies,
    queryFn: listCurrencies,
    staleTime: 24 * 60 * 60_000,
  });
}

export function useCurrencyConversion(input: CurrencyConversionRequest | null) {
  const enabled =
    input !== null &&
    VALID_AMOUNT_PATTERN.test(input.amount) &&
    Number(input.amount) > 0 &&
    /^[A-Z]{3}$/.test(input.source) &&
    /^[A-Z]{3}$/.test(input.target);

  return useQuery({
    queryKey: queryKeys.currencyConversion(input),
    queryFn: async () => {
      if (!input) throw new Error('Currency conversion input is required.');
      return convertCurrency(input);
    },
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
  });
}
