import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
import type { VerifiedFirebaseIdentity } from '../../infrastructure/auth/firebase-admin';
import { getPrisma } from '../../infrastructure/database/prisma';
import { normalizeName } from '../../shared/utils/normalize-name';
import { DEFAULT_CATEGORIES } from './default-categories';

export interface NewUserDefaults {
  currencyCode: string;
  timeZone: string;
}

export interface UserRepository {
  synchronizeIdentity(
    identity: VerifiedFirebaseIdentity,
    defaults: NewUserDefaults,
  ): Promise<AuthenticatedUserDto>;
}

function toDto(user: {
  id: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  baseCurrency: string;
  timeZone: string;
  createdAt: Date;
}): AuthenticatedUserDto {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    photoUrl: user.photoUrl,
    baseCurrency: user.baseCurrency.trim(),
    timeZone: user.timeZone,
    createdAt: user.createdAt.toISOString(),
  };
}

export class PrismaUserRepository implements UserRepository {
  private readonly prisma = getPrisma();

  public async synchronizeIdentity(
    identity: VerifiedFirebaseIdentity,
    defaults: NewUserDefaults,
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

      // A Firebase provider can be linked after registration. Matching a verified
      // email keeps the same financial profile instead of creating a duplicate user.
      const existingByEmail = await transaction.user.findUnique({
        where: { email: identity.email },
      });

      if (existingByEmail) {
        return transaction.user.update({
          where: { id: existingByEmail.id },
          data: {
            firebaseUid: identity.firebaseUid,
            displayName: identity.displayName,
            photoUrl: identity.photoUrl,
          },
        });
      }

      return transaction.user.create({
        data: {
          firebaseUid: identity.firebaseUid,
          email: identity.email,
          displayName: identity.displayName,
          photoUrl: identity.photoUrl,
          baseCurrency: defaults.currencyCode,
          timeZone: defaults.timeZone,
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
