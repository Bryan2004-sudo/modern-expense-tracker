import type { UserPreferencesDto, UpdateUserPreferencesInput } from '@expense-tracker/contracts';
export interface PreferencesRepository {
  get(userId: string): Promise<UserPreferencesDto | null>;
  update(userId: string, input: UpdateUserPreferencesInput): Promise<UserPreferencesDto>;
}
