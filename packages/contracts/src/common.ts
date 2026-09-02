import { z } from 'zod';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SIGNED_MONEY_PATTERN = /^-?\d{1,15}(?:\.\d{1,4})?$/;
const POSITIVE_MONEY_PATTERN = /^\d{1,15}(?:\.\d{1,4})?$/;

export const uuidSchema = z.string().uuid('A valid ID is required.');

export const currencyCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, 'Currency must be a three-letter ISO code.')
  .transform((value) => value.toUpperCase());

export const signedMoneySchema = z
  .string()
  .trim()
  .regex(SIGNED_MONEY_PATTERN, 'Enter a valid amount with up to four decimal places.');

export const positiveMoneySchema = z
  .string()
  .trim()
  .regex(POSITIVE_MONEY_PATTERN, 'Enter a valid positive amount with up to four decimal places.')
  .refine((value) => Number(value) > 0, 'Amount must be greater than zero.');

export const nonNegativeMoneySchema = z
  .string()
  .trim()
  .regex(POSITIVE_MONEY_PATTERN, 'Enter a valid amount with up to four decimal places.')
  .refine((value) => Number(value) >= 0, 'Amount cannot be negative.');

export const isoDateSchema = z
  .string()
  .regex(DATE_PATTERN, 'Use the YYYY-MM-DD date format.')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Enter a real calendar date.');

export const optionalBooleanQuerySchema = z.preprocess((value) => {
  if (value === undefined) return false;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
}, z.boolean());

export interface ApiFieldError {
  field?: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: ApiFieldError[];
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorBody;
  requestId: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  requestId: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ApiPaginatedResponse<T> {
  success: true;
  data: T[];
  meta: PaginationMeta;
  requestId: string;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
