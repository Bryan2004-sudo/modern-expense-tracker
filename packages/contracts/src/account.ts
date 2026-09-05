import { z } from 'zod';
import {
  currencyCodeSchema,
  optionalBooleanQuerySchema,
  signedMoneySchema,
  uuidSchema,
} from './common';
import type { ExchangeRateStatus } from './currency';

export const ACCOUNT_TYPES = ['CASH', 'BANK', 'E_WALLET', 'CREDIT_CARD'] as const;
export const accountTypeSchema = z.enum(ACCOUNT_TYPES);
export type AccountType = z.infer<typeof accountTypeSchema>;

export const accountIdParamsSchema = z.object({ id: uuidSchema });
export type AccountIdParams = z.infer<typeof accountIdParamsSchema>;

export const listAccountsQuerySchema = z.object({
  includeArchived: optionalBooleanQuerySchema,
});
export type ListAccountsQuery = z.infer<typeof listAccountsQuerySchema>;

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required.').max(80),
  type: accountTypeSchema,
  currencyCode: currencyCodeSchema.optional(),
  openingBalance: signedMoneySchema.default('0'),
});
export type CreateAccountInput = z.infer<typeof createAccountSchema>;

export const updateAccountSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    type: accountTypeSchema.optional(),
    currencyCode: currencyCodeSchema.optional(),
    openingBalance: signedMoneySchema.optional(),
    isArchived: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;

export interface AccountDto {
  id: string;
  name: string;
  type: AccountType;
  currencyCode: string;
  openingBalance: string;
  balance: string;
  baseCurrencyCode: string;
  baseOpeningBalance: string;
  baseBalance: string;
  exchangeRateToBase: string;
  exchangeRateEffectiveOn: string;
  exchangeRateProvider: string;
  exchangeRateStatus: ExchangeRateStatus;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeleteAccountResultDto {
  id: string;
  disposition: 'deleted' | 'archived';
}
