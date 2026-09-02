import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
import { getEnvironment } from '../../config/environment';
import type { VerifiedFirebaseIdentity } from '../../infrastructure/auth/firebase-admin';
import type { UserRepository } from './user.repository';

export class UserService {
  public constructor(private readonly repository: UserRepository) {}

  public synchronize(identity: VerifiedFirebaseIdentity): Promise<AuthenticatedUserDto> {
    return this.repository.synchronizeIdentity(identity, getEnvironment().DEFAULT_CURRENCY);
  }
}
