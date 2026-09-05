import type {
  CurrencyConversionDto,
  CurrencyDto,
  ExchangeRateDto,
  ExchangeRateStatus,
  ListExchangeRatesQuery,
} from '@expense-tracker/contracts';
import Decimal from 'decimal.js';
import {
  ExchangeRateProviderError,
  type ExchangeRateProvider,
  type ProviderExchangeRate,
} from '../../infrastructure/currency/exchange-rate-provider';
import { FALLBACK_CURRENCIES } from '../../infrastructure/currency/fallback-currencies';
import {
  EXCHANGE_RATE_DECIMAL_PLACES,
  IDENTITY_EXCHANGE_RATE_PROVIDER,
  applyExchangeRate,
  divideByExchangeRate,
  normalizeCurrencyCode,
  normalizeExchangeRate,
  normalizeMoney,
  normalizePositiveMoney,
} from '../../shared/currency/currency-conversion';
import { AppError } from '../../shared/errors/app-error';
import { fromIsoDate, toIsoDate } from '../../shared/utils/date';
import type { ExchangeRateRepository } from './exchange-rate.repository';
import type {
  CurrencyServicePort,
  ExchangeRateRecord,
  ResolvedExchangeRate,
  SignedCurrencyConversion,
  TransactionCurrencySnapshot,
  TransactionCurrencySnapshotInput,
} from './currency.types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ALIGNMENT_ATTEMPTS = 5;

export interface CurrencyServiceOptions {
  cacheTtlMs: number;
  staleAfterDays: number;
  currencyListCacheTtlMs: number;
  now?: () => Date;
}

interface CurrencyListCache {
  expiresAt: number;
  items: CurrencyDto[];
}

interface LatestRateCache {
  expiresAt: number;
  rate: ResolvedExchangeRate;
}

function utcDay(value: Date): Date {
  return fromIsoDate(toIsoDate(value));
}

function calendarDayDistance(earlier: Date, later: Date): number {
  return Math.max(0, Math.floor((utcDay(later).getTime() - utcDay(earlier).getTime()) / DAY_MS));
}

function sameUtcDate(left: Date, right: Date): boolean {
  return utcDay(left).getTime() === utcDay(right).getTime();
}

function combineStatuses(statuses: ExchangeRateStatus[]): ExchangeRateStatus {
  if (statuses.includes('STALE')) return 'STALE';
  if (statuses.includes('CACHED')) return 'CACHED';
  return 'LATEST';
}

function combineProviders(rates: ResolvedExchangeRate[]): string {
  const providers = [...new Set(rates.map((rate) => rate.provider))].filter(
    (provider) => provider !== IDENTITY_EXCHANGE_RATE_PROVIDER,
  );

  return providers.length > 0 ? providers.join('+').slice(0, 40) : IDENTITY_EXCHANGE_RATE_PROVIDER;
}

function toRateDto(rate: ResolvedExchangeRate): ExchangeRateDto {
  return {
    baseCurrencyCode: rate.baseCurrencyCode,
    quoteCurrencyCode: rate.quoteCurrencyCode,
    rate: normalizeExchangeRate(rate.rate),
    effectiveDate: toIsoDate(rate.effectiveDate),
    provider: rate.provider,
    fetchedAt: rate.fetchedAt.toISOString(),
    status: rate.status,
  };
}

function normalizeCurrencies(items: CurrencyDto[]): CurrencyDto[] {
  const unique = new Map<string, CurrencyDto>();

  for (const item of items) {
    const code = normalizeCurrencyCode(item.code);
    const name = item.name.trim();
    if (!name) continue;

    unique.set(code, {
      code,
      name,
      symbol: item.symbol?.trim() || null,
    });
  }

  return [...unique.values()].sort((left, right) => left.code.localeCompare(right.code));
}

export class CurrencyService implements CurrencyServicePort {
  private currencyListCache: CurrencyListCache | undefined;
  private readonly latestRateCache = new Map<string, LatestRateCache>();
  private readonly historicalRequestCache = new Map<string, ResolvedExchangeRate>();
  private readonly now: () => Date;

  public constructor(
    private readonly repository: ExchangeRateRepository,
    private readonly provider: ExchangeRateProvider,
    private readonly options: CurrencyServiceOptions,
  ) {
    this.now = options.now ?? (() => new Date());
  }

  public async listCurrencies(): Promise<CurrencyDto[]> {
    const now = this.now().getTime();

    if (this.currencyListCache && this.currencyListCache.expiresAt > now) {
      return this.currencyListCache.items.map((currency) => ({ ...currency }));
    }

    try {
      const providerItems = normalizeCurrencies(await this.provider.listCurrencies());
      const items = providerItems.length > 0 ? providerItems : FALLBACK_CURRENCIES;
      this.currencyListCache = {
        expiresAt: now + this.options.currencyListCacheTtlMs,
        items: items.map((currency) => ({ ...currency })),
      };
      return items.map((currency) => ({ ...currency }));
    } catch {
      // Avoid hammering an unavailable provider on every form render. A stale
      // catalogue is safe because it contains no rates; rate lookups still go
      // through the provider/cache path below.
      const items = this.currencyListCache?.items ?? FALLBACK_CURRENCIES;
      this.currencyListCache = {
        expiresAt: now + Math.min(this.options.currencyListCacheTtlMs, 15 * 60_000),
        items: items.map((currency) => ({ ...currency })),
      };

      // This built-in catalogue contains names and ISO codes only. It never
      // invents an exchange rate, so transaction conversion remains safe.
      return items.map((currency) => ({ ...currency }));
    }
  }

  public async assertSupportedCurrency(currencyCode: string): Promise<string> {
    const normalized = normalizeCurrencyCode(currencyCode);
    const currencies = await this.listCurrencies();

    if (!currencies.some((currency) => currency.code === normalized)) {
      throw new AppError(
        422,
        'UNSUPPORTED_CURRENCY',
        `${normalized} is not available from the configured official exchange-rate provider.`,
      );
    }

    return normalized;
  }

  public async listRates(query: ListExchangeRatesQuery): Promise<ExchangeRateDto[]> {
    const effectiveOn = query.effectiveOn ? fromIsoDate(query.effectiveOn) : undefined;
    const base = normalizeCurrencyCode(query.base);
    const quotes = [...new Set(query.quotes.map(normalizeCurrencyCode))];

    return Promise.all(
      quotes.map(async (quote) => toRateDto(await this.getRate(base, quote, effectiveOn))),
    );
  }

  public async getRate(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    effectiveOn?: Date,
  ): Promise<ResolvedExchangeRate> {
    const base = normalizeCurrencyCode(baseCurrencyCode);
    const quote = normalizeCurrencyCode(quoteCurrencyCode);
    const requestedDate = effectiveOn ? utcDay(effectiveOn) : undefined;
    const now = this.now();

    if (base === quote) {
      return {
        baseCurrencyCode: base,
        quoteCurrencyCode: quote,
        rate: normalizeExchangeRate('1'),
        effectiveDate: requestedDate ?? utcDay(now),
        provider: IDENTITY_EXCHANGE_RATE_PROVIDER,
        fetchedAt: now,
        status: 'LATEST',
      };
    }

    const today = utcDay(now);
    const historical = requestedDate !== undefined && requestedDate.getTime() < today.getTime();

    return historical
      ? this.getHistoricalRate(base, quote, requestedDate)
      : this.getLatestRate(base, quote);
  }

  public async convertSigned(
    amount: string,
    sourceCurrencyCode: string,
    targetCurrencyCode: string,
    effectiveOn?: Date,
  ): Promise<SignedCurrencyConversion> {
    const sourceAmount = normalizeMoney(amount);
    const rate = await this.getRate(sourceCurrencyCode, targetCurrencyCode, effectiveOn);

    return {
      sourceAmount,
      sourceCurrencyCode: rate.baseCurrencyCode,
      targetAmount: applyExchangeRate(sourceAmount, rate.rate),
      targetCurrencyCode: rate.quoteCurrencyCode,
      rate: rate.rate,
      effectiveDate: rate.effectiveDate,
      provider: rate.provider,
      fetchedAt: rate.fetchedAt,
      status: rate.status,
    };
  }

  public async convertForUserBase(
    amount: string,
    sourceCurrencyCode: string,
    targetCurrencyCode: string,
    userBaseCurrencyCode: string,
    effectiveOn?: Date,
  ): Promise<CurrencyConversionDto> {
    const source = normalizeCurrencyCode(sourceCurrencyCode);
    const target = normalizeCurrencyCode(targetCurrencyCode);
    const sourceAmount = normalizePositiveMoney(amount);
    const date = effectiveOn ?? utcDay(this.now());

    if (source === target) {
      const identity = await this.getRate(source, target, date);
      return {
        sourceAmount,
        sourceCurrencyCode: source,
        targetAmount: sourceAmount,
        targetCurrencyCode: target,
        rate: identity.rate,
        effectiveDate: toIsoDate(identity.effectiveDate),
        provider: identity.provider,
        status: identity.status,
      };
    }

    const snapshot = await this.createTransactionSnapshot({
      amount: sourceAmount,
      sourceCurrencyCode: source,
      baseCurrencyCode: userBaseCurrencyCode,
      destinationCurrencyCode: target,
      effectiveOn: date,
    });

    if (!snapshot.destinationAmount || !snapshot.destinationExchangeRateToBase) {
      throw new AppError(
        500,
        'CURRENCY_CONVERSION_FAILED',
        'The target amount could not be calculated.',
      );
    }

    const crossRate = new Decimal(snapshot.exchangeRateToBase)
      .dividedBy(snapshot.destinationExchangeRateToBase)
      .toDecimalPlaces(EXCHANGE_RATE_DECIMAL_PLACES, Decimal.ROUND_HALF_UP)
      .toFixed(EXCHANGE_RATE_DECIMAL_PLACES);

    return {
      sourceAmount,
      sourceCurrencyCode: source,
      targetAmount: snapshot.destinationAmount,
      targetCurrencyCode: target,
      rate: crossRate,
      effectiveDate: toIsoDate(snapshot.exchangeRateEffectiveOn),
      provider: snapshot.conversionProvider,
      status: snapshot.conversionStatus,
    };
  }

  public async createTransactionSnapshot(
    input: TransactionCurrencySnapshotInput,
  ): Promise<TransactionCurrencySnapshot> {
    const amount = normalizePositiveMoney(input.amount);
    const source = normalizeCurrencyCode(input.sourceCurrencyCode);
    const base = normalizeCurrencyCode(input.baseCurrencyCode);
    const destination = input.destinationCurrencyCode
      ? normalizeCurrencyCode(input.destinationCurrencyCode)
      : null;
    const currencies = [...new Set([source, ...(destination ? [destination] : [])])];
    const { effectiveDate, rates } = await this.resolveAlignedBaseRates(
      currencies,
      base,
      input.effectiveOn,
    );

    const sourceRate = rates.get(source);
    if (!sourceRate) {
      throw new AppError(500, 'CURRENCY_RATE_INVARIANT', `No ${source}/${base} rate was resolved.`);
    }

    const baseAmount = applyExchangeRate(amount, sourceRate.rate);
    let destinationAmount: string | null = null;
    let destinationRate: ResolvedExchangeRate | null = null;

    if (destination) {
      destinationRate = rates.get(destination) ?? null;
      if (!destinationRate) {
        throw new AppError(
          500,
          'CURRENCY_RATE_INVARIANT',
          `No ${destination}/${base} rate was resolved.`,
        );
      }

      // Moving money between two accounts in the same currency must preserve
      // the exact native amount. Routing through a rounded base amount could
      // otherwise introduce a 0.0001-unit difference.
      destinationAmount =
        destination === source ? amount : divideByExchangeRate(baseAmount, destinationRate.rate);
    }

    const participatingRates = [sourceRate, ...(destinationRate ? [destinationRate] : [])];
    const conversionProvider = combineProviders(participatingRates);
    const conversionStatus = combineStatuses(participatingRates.map((rate) => rate.status));

    return {
      amount,
      currencyCode: source,
      baseCurrencyCode: base,
      exchangeRateToBase: sourceRate.rate,
      baseAmount,
      exchangeRateEffectiveOn: effectiveDate,
      exchangeRateProvider: conversionProvider,
      exchangeRateStatus: sourceRate.status,
      destinationAmount,
      destinationCurrencyCode: destination,
      destinationExchangeRateToBase: destinationRate?.rate ?? null,
      // Keep the exact same base value on both transfer sides. This prevents
      // rounding the destination amount from creating or destroying net worth.
      destinationBaseAmount: destination ? baseAmount : null,
      destinationExchangeRateStatus: destinationRate?.status ?? null,
      conversionProvider,
      conversionStatus,
    };
  }

  private async getLatestRate(base: string, quote: string): Promise<ResolvedExchangeRate> {
    const cacheKey = `${base}:${quote}`;
    const now = this.now();
    const memoryCached = this.latestRateCache.get(cacheKey);

    if (memoryCached && memoryCached.expiresAt > now.getTime()) {
      return {
        ...memoryCached.rate,
        status: memoryCached.rate.status === 'STALE' ? 'STALE' : 'CACHED',
      };
    }

    const cached = await this.repository.findLatest(base, quote, this.provider.name);
    const cacheWasFetchedRecently =
      cached !== null && now.getTime() - cached.fetchedAt.getTime() <= this.options.cacheTtlMs;

    // Only a rate whose effective date is today can be trusted as a persisted
    // "latest" cache hit without contacting the provider. A historical lookup
    // may have inserted a recent-but-older row moments ago, and `fetchedAt`
    // alone cannot distinguish that row from a latest-rate request.
    if (cached && cacheWasFetchedRecently && sameUtcDate(cached.effectiveDate, now)) {
      const resolved = this.withStatus(cached, 'CACHED');
      this.latestRateCache.set(cacheKey, {
        expiresAt: now.getTime() + this.options.cacheTtlMs,
        rate: resolved,
      });
      return resolved;
    }

    let providerRate: ProviderExchangeRate;
    try {
      providerRate = await this.provider.getRate({
        baseCurrencyCode: base,
        quoteCurrencyCode: quote,
      });
    } catch (error: unknown) {
      if (cached) {
        const status: ExchangeRateStatus =
          calendarDayDistance(cached.effectiveDate, now) > this.options.staleAfterDays
            ? 'STALE'
            : 'CACHED';
        const resolved = this.withStatus(cached, status);

        // During an outage, briefly retain the fallback in memory so one page
        // render does not repeatedly call an unavailable provider. The next
        // process restart or cache expiry still attempts to refresh it.
        this.latestRateCache.set(cacheKey, {
          expiresAt: now.getTime() + Math.min(this.options.cacheTtlMs, 15 * 60_000),
          rate: resolved,
        });
        return resolved;
      }

      throw this.providerFailure(base, quote, error);
    }

    if (providerRate.effectiveDate.getTime() > utcDay(now).getTime()) {
      throw new AppError(
        502,
        'INVALID_EXCHANGE_RATE_DATE',
        `The official provider returned a future ${toIsoDate(providerRate.effectiveDate)} rate for ${base}/${quote}.`,
      );
    }

    const stored = await this.repository.upsert({ ...providerRate, fetchedAt: now });
    const resolved = this.withStatus(stored, 'LATEST');
    this.latestRateCache.set(cacheKey, {
      expiresAt: now.getTime() + this.options.cacheTtlMs,
      rate: resolved,
    });
    return resolved;
  }

  private async getHistoricalRate(
    base: string,
    quote: string,
    requestedDate: Date,
  ): Promise<ResolvedExchangeRate> {
    const cacheKey = `${base}:${quote}:${toIsoDate(requestedDate)}`;
    const memoryCached = this.historicalRequestCache.get(cacheKey);

    if (memoryCached) {
      return {
        ...memoryCached,
        status: memoryCached.status === 'STALE' ? 'STALE' : 'CACHED',
      };
    }

    const exact = await this.repository.findExact(base, quote, requestedDate, this.provider.name);

    if (exact) {
      const resolved = this.withStatus(exact, 'CACHED');
      this.historicalRequestCache.set(cacheKey, resolved);
      return resolved;
    }

    let providerRate: ProviderExchangeRate;
    try {
      providerRate = await this.provider.getRate({
        baseCurrencyCode: base,
        quoteCurrencyCode: quote,
        effectiveOn: requestedDate,
      });
    } catch (error: unknown) {
      const fallback = await this.repository.findOnOrBefore(
        base,
        quote,
        requestedDate,
        this.provider.name,
      );

      if (!fallback) throw this.providerFailure(base, quote, error, requestedDate);

      const resolved = this.withStatus(fallback, 'STALE');
      this.historicalRequestCache.set(cacheKey, resolved);
      return resolved;
    }

    if (providerRate.effectiveDate.getTime() > requestedDate.getTime()) {
      throw new AppError(
        502,
        'INVALID_EXCHANGE_RATE_DATE',
        `The official provider returned a ${toIsoDate(providerRate.effectiveDate)} rate for the requested ${toIsoDate(requestedDate)} date.`,
      );
    }

    const stored = await this.repository.upsert({ ...providerRate, fetchedAt: this.now() });
    const resolved = this.withStatus(stored, 'LATEST');
    this.historicalRequestCache.set(cacheKey, resolved);
    return resolved;
  }

  private async resolveAlignedBaseRates(
    currencies: string[],
    baseCurrencyCode: string,
    effectiveOn: Date,
  ): Promise<{ effectiveDate: Date; rates: Map<string, ResolvedExchangeRate> }> {
    const base = normalizeCurrencyCode(baseCurrencyCode);
    const normalizedCurrencies = [...new Set(currencies.map(normalizeCurrencyCode))];
    const nonIdentity = normalizedCurrencies.filter((currency) => currency !== base);
    let targetDate = utcDay(effectiveOn);
    let resolved: ResolvedExchangeRate[] = [];

    for (
      let attempt = 0;
      attempt < MAX_ALIGNMENT_ATTEMPTS && nonIdentity.length > 0;
      attempt += 1
    ) {
      resolved = await Promise.all(
        nonIdentity.map((currency) => this.getRate(currency, base, targetDate)),
      );
      const firstResolved = resolved[0];
      if (!firstResolved) {
        throw new AppError(
          500,
          'CURRENCY_RATE_INVARIANT',
          'No exchange rates were resolved for date alignment.',
        );
      }

      const earliest = resolved.reduce(
        (current, rate) =>
          rate.effectiveDate.getTime() < current.getTime() ? rate.effectiveDate : current,
        firstResolved.effectiveDate,
      );

      if (resolved.every((rate) => sameUtcDate(rate.effectiveDate, earliest))) {
        targetDate = utcDay(earliest);
        break;
      }

      targetDate = utcDay(earliest);
    }

    if (resolved.some((rate) => !sameUtcDate(rate.effectiveDate, targetDate))) {
      throw new AppError(
        503,
        'EXCHANGE_RATE_DATE_MISMATCH',
        'The official rates could not be aligned to one common effective date. Try again later.',
      );
    }

    const rates = new Map<string, ResolvedExchangeRate>();
    for (const rate of resolved) rates.set(rate.baseCurrencyCode, rate);

    if (normalizedCurrencies.includes(base)) {
      rates.set(base, await this.getRate(base, base, targetDate));
    }

    return { effectiveDate: targetDate, rates };
  }

  private withStatus(record: ExchangeRateRecord, status: ExchangeRateStatus): ResolvedExchangeRate {
    return { ...record, status };
  }

  private providerFailure(
    base: string,
    quote: string,
    error: unknown,
    effectiveOn?: Date,
  ): AppError {
    const dateSuffix = effectiveOn ? ` on or before ${toIsoDate(effectiveOn)}` : '';

    if (error instanceof ExchangeRateProviderError) {
      if (error.kind === 'NOT_FOUND') {
        return new AppError(
          422,
          'EXCHANGE_RATE_NOT_AVAILABLE',
          `No official ${base}/${quote} exchange rate is available${dateSuffix}.`,
        );
      }

      if (error.kind === 'INVALID_RESPONSE') {
        return new AppError(
          502,
          'INVALID_EXCHANGE_RATE_RESPONSE',
          `The official provider returned invalid data for ${base}/${quote}.`,
        );
      }
    }

    return new AppError(
      503,
      'EXCHANGE_RATE_UNAVAILABLE',
      `No official or cached ${base}/${quote} exchange rate is currently available.`,
    );
  }
}
