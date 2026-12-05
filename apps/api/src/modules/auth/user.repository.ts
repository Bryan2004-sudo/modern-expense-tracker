import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
import { getPrisma } from '../../infrastructure/database/prisma';
import type { VerifiedFirebaseIdentity } from '../../infrastructure/auth/firebase-admin';
import { AppError } from '../../shared/errors/app-error';
import { normalizeName } from '../../shared/utils/normalize-name';
import { DEFAULT_CATEGORIES } from './default-categories';

export interface UserRepository {
  synchronizeIdentity(
    identity: VerifiedFirebaseIdentity,
    defaultCurrency: string,
  ): Promise<AuthenticatedUserDto>;
}

function toDto(user: {
  id: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  baseCurrency: string;
  createdAt: Date;
}): AuthenticatedUserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    photoUrl: user.photoUrl,
    baseCurrency: user.baseCurrency.trim(),
    createdAt: user.createdAt.toISOString(),
  };
}

export class PrismaUserRepository implements UserRepository {
  private readonly prisma = getPrisma();

  public async synchronizeIdentity(
    identity: VerifiedFirebaseIdentity,
    defaultCurrency: string,
  ): Promise<AuthenticatedUserDto> {
    const user = await this.prisma.$transaction(async (transaction) => {
      const existingByUid = await transaction.user.findUnique({
        where: { firebaseUid: identity.firebaseUid },
      });

      if (existingByUid) {
        return transaction.user.update({
          where: { id: existingByUid.id },
          data: {
            email: identity.email,
            displayName: identity.displayName,
            photoUrl: identity.photoUrl,
          },
        });
      }

      // Only the Firebase UID identifies the owner. Link providers in Firebase,
      // never reassign an existing financial profile based on email alone.
      const existingByEmail = await transaction.user.findUnique({
        where: { email: identity.email },
      });

      if (existingByEmail) {
        throw new AppError(
          409,
          'IDENTITY_CONFLICT',
          'Unable to associate this identity with an existing account.',
        );
      }

      return transaction.user.create({
        data: {
          firebaseUid: identity.firebaseUid,
          email: identity.email,
          displayName: identity.displayName,
          photoUrl: identity.photoUrl,
          baseCurrency: defaultCurrency,
          categories: {
            create: DEFAULT_CATEGORIES.map((category) => ({
              name: category.name,
              normalizedName: normalizeName(category.name),
              type: category.type,
              source: 'DEFAULT' as const,
            })),
          },
        },
      });
    });

    return toDto(user);
  }
}
