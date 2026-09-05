import { z } from 'zod';
import {
  normalizeCurrencyCode,
  normalizeExchangeRate,
} from '../../shared/currency/currency-conversion';
import { fromIsoDate, toIsoDate } from '../../shared/utils/date';
import {
  ExchangeRateProviderError,
  type ExchangeRateProvider,
  type ProviderCurrency,
  type ProviderExchangeRate,
  type ProviderRateRequest,
} from './exchange-rate-provider';

export const FRANKFURTER_PROVIDER_NAME = 'FRANKFURTER';

const rateResponseSchema = z.object({
  date: z.string(),
  base: z.string(),
  quote: z.string(),
  rate: z.union([z.number().positive(), z.string().trim().min(1)]),
});

const currencyResponseSchema = z.array(
  z.object({
    iso_code: z.string(),
    name: z.string().trim().min(1),
    symbol: z.string().nullable().optional(),
  }),
);

export interface FrankfurterProviderOptions {
  baseUrl: string;
  timeoutMs: number;
  fetchImplementation?: typeof fetch;
}

function readProviderMessage(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) return undefined;

  for (const key of ['message', 'error', 'detail']) {
    const value = (payload as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }

  return undefined;
}

export class FrankfurterExchangeRateProvider implements ExchangeRateProvider {
  public readonly name = FRANKFURTER_PROVIDER_NAME;
  private readonly baseUrl: string;
  private readonly fetchImplementation: typeof fetch;

  public constructor(private readonly options: FrankfurterProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImplementation = options.fetchImplementation ?? fetch;
  }

  public async listCurrencies(): Promise<ProviderCurrency[]> {
    const payload = await this.request('/currencies');

    try {
      const parsed = currencyResponseSchema.parse(payload);
      const unique = new Map<string, ProviderCurrency>();

      for (const currency of parsed) {
        const code = normalizeCurrencyCode(currency.iso_code);
        unique.set(code, {
          code,
          name: currency.name.trim(),
          symbol: currency.symbol?.trim() || null,
        });
      }

      return [...unique.values()].sort((left, right) => left.code.localeCompare(right.code));
    } catch (error: unknown) {
      throw new ExchangeRateProviderError(
        'INVALID_RESPONSE',
        'Frankfurter returned an invalid currency catalogue.',
        { cause: error },
      );
    }
  }

  public async getRate(request: ProviderRateRequest): Promise<ProviderExchangeRate> {
    const base = normalizeCurrencyCode(request.baseCurrencyCode);
    const quote = normalizeCurrencyCode(request.quoteCurrencyCode);
    const dateQuery = request.effectiveOn
      ? `?date=${encodeURIComponent(toIsoDate(request.effectiveOn))}`
      : '';
    const payload = await this.request(
      `/rate/${encodeURIComponent(base)}/${encodeURIComponent(quote)}${dateQuery}`,
    );

    try {
      const parsed = rateResponseSchema.parse(payload);
      const responseBase = normalizeCurrencyCode(parsed.base);
      const responseQuote = normalizeCurrencyCode(parsed.quote);
      const effectiveDate = fromIsoDate(parsed.date);

      if (responseBase !== base || responseQuote !== quote) {
        throw new RangeError(
          `Frankfurter returned ${responseBase}/${responseQuote} instead of ${base}/${quote}.`,
        );
      }

      if (Number.isNaN(effectiveDate.getTime())) {
        throw new RangeError('Frankfurter returned an invalid effective date.');
      }

      return {
        baseCurrencyCode: responseBase,
        quoteCurrencyCode: responseQuote,
        rate: normalizeExchangeRate(String(parsed.rate)),
        effectiveDate,
        provider: this.name,
      };
    } catch (error: unknown) {
      if (error instanceof ExchangeRateProviderError) throw error;
      throw new ExchangeRateProviderError(
        'INVALID_RESPONSE',
        error instanceof Error
          ? error.message
          : 'Frankfurter returned an invalid exchange-rate response.',
        { cause: error },
      );
    }
  }

  private async request(path: string): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);

    try {
      const response = await this.fetchImplementation(`${this.baseUrl}${path}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const kind = [400, 404, 422].includes(response.status) ? 'NOT_FOUND' : 'UNAVAILABLE';
        throw new ExchangeRateProviderError(
          kind,
          readProviderMessage(payload) ??
            `Frankfurter returned HTTP ${response.status} for the requested rate.`,
        );
      }

      if (payload === null) {
        throw new ExchangeRateProviderError(
          'INVALID_RESPONSE',
          'Frankfurter returned a successful response without valid JSON.',
        );
      }

      return payload;
    } catch (error: unknown) {
      if (error instanceof ExchangeRateProviderError) throw error;

      const message =
        error instanceof Error && error.name === 'AbortError'
          ? `Frankfurter did not respond within ${this.options.timeoutMs} milliseconds.`
          : `Frankfurter could not be reached: ${
              error instanceof Error ? error.message : 'unknown network error'
            }`;

      throw new ExchangeRateProviderError('UNAVAILABLE', message, { cause: error });
    } finally {
      clearTimeout(timeout);
    }
  }
}
