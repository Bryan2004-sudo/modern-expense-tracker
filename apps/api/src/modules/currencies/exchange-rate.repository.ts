import { getPrisma } from '../../infrastructure/database/prisma';
import type { ExchangeRateRecord, SaveExchangeRateRecord } from './currency.types';

export interface ExchangeRateRepository {
  findExact(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    effectiveDate: Date,
    provider: string,
  ): Promise<ExchangeRateRecord | null>;
  findLatest(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    provider: string,
  ): Promise<ExchangeRateRecord | null>;
  findOnOrBefore(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    effectiveDate: Date,
    provider: string,
  ): Promise<ExchangeRateRecord | null>;
  upsert(input: SaveExchangeRateRecord): Promise<ExchangeRateRecord>;
}

function toRecord(rate: {
  id: string;
  baseCurrencyCode: string;
  quoteCurrencyCode: string;
  rate: { toString(): string };
  effectiveDate: Date;
  provider: string;
  fetchedAt: Date;
}): ExchangeRateRecord {
  return {
    ...rate,
    baseCurrencyCode: rate.baseCurrencyCode.trim(),
    quoteCurrencyCode: rate.quoteCurrencyCode.trim(),
    rate: rate.rate.toString(),
  };
}

export class PrismaExchangeRateRepository implements ExchangeRateRepository {
  private readonly prisma = getPrisma();

  public async findExact(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    effectiveDate: Date,
    provider: string,
  ): Promise<ExchangeRateRecord | null> {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: { baseCurrencyCode, quoteCurrencyCode, effectiveDate, provider },
    });
    return rate ? toRecord(rate) : null;
  }

  public async findLatest(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    provider: string,
  ): Promise<ExchangeRateRecord | null> {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: { baseCurrencyCode, quoteCurrencyCode, provider },
      orderBy: [{ effectiveDate: 'desc' }, { fetchedAt: 'desc' }],
    });
    return rate ? toRecord(rate) : null;
  }

  public async findOnOrBefore(
    baseCurrencyCode: string,
    quoteCurrencyCode: string,
    effectiveDate: Date,
    provider: string,
  ): Promise<ExchangeRateRecord | null> {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: {
        baseCurrencyCode,
        quoteCurrencyCode,
        provider,
        effectiveDate: { lte: effectiveDate },
      },
      orderBy: [{ effectiveDate: 'desc' }, { fetchedAt: 'desc' }],
    });
    return rate ? toRecord(rate) : null;
  }

  public async upsert(input: SaveExchangeRateRecord): Promise<ExchangeRateRecord> {
    const rate = await this.prisma.exchangeRate.upsert({
      where: {
        baseCurrencyCode_quoteCurrencyCode_effectiveDate_provider: {
          baseCurrencyCode: input.baseCurrencyCode,
          quoteCurrencyCode: input.quoteCurrencyCode,
          effectiveDate: input.effectiveDate,
          provider: input.provider,
        },
      },
      create: input,
      update: { rate: input.rate, fetchedAt: input.fetchedAt },
    });
    return toRecord(rate);
  }
}
