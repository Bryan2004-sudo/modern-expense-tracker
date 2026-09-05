import { getEnvironment } from '../../config/environment';
import { FrankfurterExchangeRateProvider } from '../../infrastructure/currency/frankfurter.provider';
import { CurrencyService } from './currency.service';
import { PrismaExchangeRateRepository } from './exchange-rate.repository';

export function createCurrencyService(): CurrencyService {
  const environment = getEnvironment();
  return new CurrencyService(
    new PrismaExchangeRateRepository(),
    new FrankfurterExchangeRateProvider({
      baseUrl: environment.EXCHANGE_RATE_API_URL,
      timeoutMs: environment.EXCHANGE_RATE_TIMEOUT_MS,
    }),
    {
      cacheTtlMs: environment.EXCHANGE_RATE_CACHE_TTL_MINUTES * 60_000,
      staleAfterDays: environment.EXCHANGE_RATE_STALE_AFTER_DAYS,
      currencyListCacheTtlMs: environment.CURRENCY_LIST_CACHE_TTL_MINUTES * 60_000,
    },
  );
}
