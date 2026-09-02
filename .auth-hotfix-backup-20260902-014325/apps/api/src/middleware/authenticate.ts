import type { RequestHandler } from 'express';
import {
  verifyFirebaseIdToken,
  type VerifiedFirebaseIdentity,
} from '../infrastructure/auth/firebase-admin';
import { UserService } from '../modules/auth/user.service';
import { PrismaUserRepository } from '../modules/auth/user.repository';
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

    void dependencies
      .tokenVerifier(token)
      .catch((error: unknown) => {
        if (error instanceof AppError) {
          throw error;
        }

        const firebaseError =
          typeof error === 'object' && error !== null
            ? (error as { code?: unknown; message?: unknown })
            : undefined;

        console.error('Firebase token verification failed:', {
          code: typeof firebaseError?.code === 'string' ? firebaseError.code : 'UNKNOWN',
          message:
            typeof firebaseError?.message === 'string'
              ? firebaseError.message
              : 'No Firebase error message was provided.',
        });

        throw new AppError(
          401,
          'INVALID_AUTH_TOKEN',
          'The Firebase ID token is invalid or expired.',
        );
      })
      .then((identity) => dependencies.userService.synchronize(identity))
      .then((user) => {
        request.authenticatedUser = user;
        next();
      })
      .catch((error: unknown) => {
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
