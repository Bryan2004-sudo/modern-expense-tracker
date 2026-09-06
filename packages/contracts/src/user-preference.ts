import { z } from 'zod';
import { currencyCodeSchema, ianaTimeZoneSchema } from './common';

export const updateUserPreferencesSchema = z
  .object({
    baseCurrency: currencyCodeSchema.optional(),
    timeZone: ianaTimeZoneSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one preference to update.');
export type UpdateUserPreferencesInput = z.infer<typeof updateUserPreferencesSchema>;

export interface UserPreferencesDto {
  baseCurrency: string;
  timeZone: string;
}
