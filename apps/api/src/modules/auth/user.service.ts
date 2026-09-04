import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
import { getEnvironment } from '../../config/environment';
import type { VerifiedFirebaseIdentity } from '../../infrastructure/auth/firebase-admin';
import type { UserRepository } from './user.repository';

export class UserService {
  public constructor(private readonly repository: UserRepository) {}

  public synchronize(identity: VerifiedFirebaseIdentity): Promise<AuthenticatedUserDto> {
    const environment = getEnvironment();
    return this.repository.synchronizeIdentity(identity, {
      currencyCode: environment.DEFAULT_CURRENCY,
      timeZone: environment.DEFAULT_TIME_ZONE,
    });
  }
}
