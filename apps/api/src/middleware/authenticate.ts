import type { RequestHandler } from 'express';
import {
  verifyFirebaseIdToken,
  type VerifiedFirebaseIdentity,
} from '../infrastructure/auth/firebase-admin';
import { PrismaUserRepository } from '../modules/auth/user.repository';
import { UserService } from '../modules/auth/user.service';
import { AppError } from '../shared/errors/app-error';

export type TokenVerifier = (token: string) => Promise<VerifiedFirebaseIdentity>;

export interface AuthenticationDependencies {
  tokenVerifier: TokenVerifier;
  userService: UserService;
}

function defaultDependencies(): AuthenticationDependencies {
  return {
    tokenVerifier: verifyFirebaseIdToken,
    userService: new UserService(new PrismaUserRepository()),
  };
}

export function createAuthenticate(
  dependencies: AuthenticationDependencies = defaultDependencies(),
): RequestHandler {
  return (request, _response, next) => {
    const authorization = request.header('authorization');

    if (!authorization?.startsWith('Bearer ')) {
      next(
        new AppError(
          401,
          'AUTHENTICATION_REQUIRED',
          'A Firebase ID token is required in the Authorization header.',
        ),
      );
      return;
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'INVALID_AUTH_TOKEN', 'The authentication token is empty.'));
      return;
    }

    void (async () => {
      // Firebase errors are already mapped to clear AppErrors by
      // verifyFirebaseIdToken. Database synchronization is outside that catch,
      // so PostgreSQL failures are no longer mislabeled as invalid tokens.
      const identity = await dependencies.tokenVerifier(token);
      const user = await dependencies.userService.synchronize(identity);
      request.authenticatedUser = user;
      next();
    })().catch((error: unknown) => {
      next(error);
    });
  };
}

export function requireAuthenticatedUser(request: Express.Request) {
  if (!request.authenticatedUser) {
    throw new AppError(401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.');
  }

  return request.authenticatedUser;
}
