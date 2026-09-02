import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getEnvironment } from '../../config/environment';
import { AppError } from '../../shared/errors/app-error';

export interface VerifiedFirebaseIdentity {
  firebaseUid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
}

interface FirebaseErrorLike {
  code?: unknown;
  message?: unknown;
}

const FIREBASE_APP_NAME = 'ledgerly-expense-tracker-api';
let firebaseApp: App | undefined;

function isPlaceholder(value: string): boolean {
  const normalized = value.toLowerCase();
  return (
    normalized.includes('your-firebase') ||
    normalized.includes('replace-with') ||
    normalized.includes('example.iam.gserviceaccount.com')
  );
}

function getFirebaseApp(): App {
  if (firebaseApp) return firebaseApp;

  const environment = getEnvironment();
  const projectId = environment.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = environment.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = environment.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();

  if (
    !projectId ||
    !clientEmail ||
    !privateKey ||
    isPlaceholder(projectId) ||
    isPlaceholder(clientEmail) ||
    isPlaceholder(privateKey)
  ) {
    throw new AppError(
      500,
      'FIREBASE_NOT_CONFIGURED',
      'Firebase Admin credentials are missing or still contain placeholder values in apps/api/.env.',
    );
  }

  const expectedEmailSuffix = `@${projectId}.iam.gserviceaccount.com`;
  if (!clientEmail.endsWith(expectedEmailSuffix)) {
    throw new AppError(
      500,
      'FIREBASE_PROJECT_MISMATCH',
      'FIREBASE_CLIENT_EMAIL belongs to a different Firebase project. Generate an Admin key from the same project used in apps/web/.env.local.',
    );
  }

  if (
    !privateKey.includes('-----BEGIN PRIVATE KEY-----') ||
    !privateKey.includes('-----END PRIVATE KEY-----')
  ) {
    throw new AppError(
      500,
      'FIREBASE_PRIVATE_KEY_INVALID',
      'FIREBASE_PRIVATE_KEY is incomplete or incorrectly formatted in apps/api/.env.',
    );
  }

  const existingApp = getApps().find((app) => app.name === FIREBASE_APP_NAME);
  firebaseApp =
    existingApp ??
    initializeApp(
      {
        projectId,
        credential: cert({ projectId, clientEmail, privateKey }),
      },
      FIREBASE_APP_NAME,
    );

  return firebaseApp;
}

function readTokenAudience(token: string): string | undefined {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return undefined;

  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      aud?: unknown;
    };
    return typeof payload.aud === 'string' ? payload.aud : undefined;
  } catch {
    return undefined;
  }
}

function firebaseErrorDetails(error: unknown): { code: string; message: string } {
  const candidate =
    typeof error === 'object' && error !== null ? (error as FirebaseErrorLike) : undefined;

  return {
    code: typeof candidate?.code === 'string' ? candidate.code : 'auth/unknown-error',
    message:
      typeof candidate?.message === 'string'
        ? candidate.message
        : 'Firebase did not provide an error message.',
  };
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseIdentity> {
  const environment = getEnvironment();
  const expectedProjectId = environment.FIREBASE_PROJECT_ID?.trim();
  const tokenAudience = readTokenAudience(token);

  // This is only an early configuration check. Identity is never trusted until
  // Firebase Admin cryptographically verifies the complete token below.
  if (expectedProjectId && tokenAudience && tokenAudience !== expectedProjectId) {
    throw new AppError(
      401,
      'FIREBASE_PROJECT_MISMATCH',
      `The browser token belongs to Firebase project "${tokenAudience}", but the API is configured for "${expectedProjectId}". Use one Firebase project for both apps.`,
    );
  }

  try {
    // Standard verification checks signature, issuer, audience, and expiration.
    // Revocation lookup is intentionally omitted for the local Phase 1 MVP.
    const decodedToken = await getAuth(getFirebaseApp()).verifyIdToken(token);

    if (!decodedToken.email) {
      throw new AppError(
        401,
        'EMAIL_REQUIRED',
        'The authenticated Firebase account does not provide an email address.',
      );
    }

    return {
      firebaseUid: decodedToken.uid,
      email: decodedToken.email.toLowerCase(),
      displayName: typeof decodedToken.name === 'string' ? decodedToken.name : null,
      photoUrl: typeof decodedToken.picture === 'string' ? decodedToken.picture : null,
    };
  } catch (error: unknown) {
    if (error instanceof AppError) throw error;

    const details = firebaseErrorDetails(error);
    console.error('Firebase ID-token verification failed:', details);

    const lowerMessage = details.message.toLowerCase();

    if (
      details.code === 'auth/invalid-credential' ||
      lowerMessage.includes('private key') ||
      lowerMessage.includes('credential')
    ) {
      throw new AppError(
        500,
        'FIREBASE_ADMIN_INVALID_CREDENTIALS',
        'The Firebase Admin credentials are invalid. Generate a new service-account key from the same Firebase project used by the frontend.',
      );
    }

    if (details.code === 'auth/id-token-expired') {
      throw new AppError(
        401,
        'FIREBASE_TOKEN_EXPIRED',
        'Your Firebase session expired. Sign in again.',
      );
    }

    if (details.code === 'auth/id-token-revoked') {
      throw new AppError(
        401,
        'FIREBASE_TOKEN_REVOKED',
        'Your Firebase session was revoked. Sign in again.',
      );
    }

    if (details.code === 'auth/user-disabled') {
      throw new AppError(401, 'FIREBASE_USER_DISABLED', 'This Firebase account is disabled.');
    }

    if (
      lowerMessage.includes('incorrect "aud"') ||
      lowerMessage.includes('audience') ||
      lowerMessage.includes('project id')
    ) {
      throw new AppError(
        401,
        'FIREBASE_PROJECT_MISMATCH',
        'The frontend and API are connected to different Firebase projects.',
      );
    }

    throw new AppError(
      401,
      'INVALID_AUTH_TOKEN',
      environment.NODE_ENV === 'development'
        ? `Firebase rejected the login token (${details.code}). Check the API terminal for the exact reason.`
        : 'The Firebase ID token is invalid or expired.',
    );
  }
}
