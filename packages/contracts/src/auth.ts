import { z } from 'zod';
import { currencyCodeSchema, ianaTimeZoneSchema } from './common';

export const syncSessionSchema = z.object({
  baseCurrency: currencyCodeSchema.optional(),
  timeZone: ianaTimeZoneSchema.optional(),
});

export type SyncSessionInput = z.infer<typeof syncSessionSchema>;

export interface AuthenticatedUserDto {
  id: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  baseCurrency: string;
  timeZone: string;
  createdAt: string;
}
