import type {
  CurrencyConversionDto,
  CurrencyDto,
  ExchangeRateDto,
  ExchangeRateStatus,
  ListExchangeRatesQuery,
} from '@expense-tracker/contracts';
import type { ProviderExchangeRate } from '../../infrastructure/currency/exchange-rate-provider';

export interface ExchangeRateRecord extends ProviderExchangeRate {
  id: string;
  fetchedAt: Date;
}

export interface SaveExchangeRateRecord extends ProviderExchangeRate {
  fetchedAt: Date;
}

export interface ResolvedExchangeRate extends ProviderExchangeRate {
  fetchedAt: Date;
  status: ExchangeRateStatus;
}

export interface SignedCurrencyConversion {
  sourceAmount: string;
  sourceCurrencyCode: string;
  targetAmount: string;
  targetCurrencyCode: string;
  rate: string;
  effectiveDate: Date;
  provider: string;
  fetchedAt: Date;
  status: ExchangeRateStatus;
}

export interface TransactionCurrencySnapshotInput {
  amount: string;
  sourceCurrencyCode: string;
  baseCurrencyCode: string;
  destinationCurrencyCode?: string | null;
  effectiveOn: Date;
}

/**
 * Values persisted with a transaction so historical reports never change
 * when a later official exchange rate is published.
 */
export interface TransactionCurrencySnapshot {
  amount: string;
  currencyCode: string;
  baseCurrencyCode: string;
  exchangeRateToBase: string;
  baseAmount: string;
  exchangeRateEffectiveOn: Date;
  exchangeRateProvider: string;
  exchangeRateStatus: ExchangeRateStatus;
  destinationAmount: string | null;
  destinationCurrencyCode: string | null;
  destinationExchangeRateToBase: string | null;
  destinationBaseAmount: string | null;
  destinationExchangeRateStatus: ExchangeRateStatus | null;
  conversionProvider: string;
  conversionStatus: ExchangeRateStatus;
}

export interface CurrencyServicePort {
  listCurrencies(): Promise<CurrencyDto[]>;
  assertSupportedCurrency(currencyCode: string): Promise<string>;
  listRates(query: ListExchangeRatesQuery): Promise<ExchangeRateDto[]>;
  getRate(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    effectiveOn?: Date,
  ): Promise<ResolvedExchangeRate>;
  convertSigned(
    amount: string,
    sourceCurrencyCode: string,
    targetCurrencyCode: string,
    effectiveOn?: Date,
  ): Promise<SignedCurrencyConversion>;
  convertForUserBase(
    amount: string,
    sourceCurrencyCode: string,
    targetCurrencyCode: string,
    userBaseCurrencyCode: string,
    effectiveOn?: Date,
  ): Promise<CurrencyConversionDto>;
  createTransactionSnapshot(
    input: TransactionCurrencySnapshotInput,
  ): Promise<TransactionCurrencySnapshot>;
}
