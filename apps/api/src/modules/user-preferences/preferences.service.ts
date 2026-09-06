import type { UpdateUserPreferencesInput, UserPreferencesDto } from '@expense-tracker/contracts';
import { AppError } from '../../shared/errors/app-error';
import type { CurrencyServicePort } from '../currencies/currency.types';
import type { PreferencesRepository } from './preferences.types';
export class PreferencesService {
  public constructor(
    private readonly repository: PreferencesRepository,
    private readonly currencies: Pick<CurrencyServicePort, 'assertSupportedCurrency'>,
  ) {}
  public async get(userId: string): Promise<UserPreferencesDto> {
    const prefs = await this.repository.get(userId);
    if (!prefs) throw new AppError(404, 'USER_NOT_FOUND', 'The user profile was not found.');
    return prefs;
  }
  public async update(
    userId: string,
    input: UpdateUserPreferencesInput,
  ): Promise<UserPreferencesDto> {
    if (input.baseCurrency) await this.currencies.assertSupportedCurrency(input.baseCurrency);
    return this.repository.update(userId, input);
  }
}
