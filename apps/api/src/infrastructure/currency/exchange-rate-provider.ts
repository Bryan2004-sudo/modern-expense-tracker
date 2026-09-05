export interface ProviderCurrency {
  code: string;
  name: string;
  symbol: string | null;
}

export interface ProviderRateRequest {
  baseCurrencyCode: string;
  quoteCurrencyCode: string;
  effectiveOn?: Date;
}

export interface ProviderExchangeRate {
  baseCurrencyCode: string;
  quoteCurrencyCode: string;
  rate: string;
  effectiveDate: Date;
  provider: string;
}

export type ExchangeRateProviderFailureKind = 'NOT_FOUND' | 'UNAVAILABLE' | 'INVALID_RESPONSE';

/**
 * A typed boundary error from an external exchange-rate provider.
 *
 * The application service uses `kind` to choose a truthful HTTP response:
 * unsupported/missing historical rates are validation errors, temporary
 * network problems are service-unavailable errors, and malformed provider
 * payloads are upstream-response errors.
 */
export class ExchangeRateProviderError extends Error {
  public constructor(
    public readonly kind: ExchangeRateProviderFailureKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ExchangeRateProviderError';
  }
}

export interface ExchangeRateProvider {
  readonly name: string;
  listCurrencies(): Promise<ProviderCurrency[]>;
  getRate(request: ProviderRateRequest): Promise<ProviderExchangeRate>;
}
