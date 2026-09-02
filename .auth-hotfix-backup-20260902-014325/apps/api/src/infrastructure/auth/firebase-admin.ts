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

let firebaseApp: App | undefined;

function getFirebaseApp(): App {
  if (firebaseApp) return firebaseApp;

  const environment = getEnvironment();
  if (
    !environment.FIREBASE_PROJECT_ID ||
    !environment.FIREBASE_CLIENT_EMAIL ||
    !environment.FIREBASE_PRIVATE_KEY
  ) {
    throw new AppError(
      500,
      'FIREBASE_NOT_CONFIGURED',
      'Firebase Admin credentials are not configured on the API server.',
    );
  }

  firebaseApp =
    getApps()[0] ??
    initializeApp({
      credential: cert({
        projectId: environment.FIREBASE_PROJECT_ID,
        clientEmail: environment.FIREBASE_CLIENT_EMAIL,
        privateKey: environment.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
      }),
    });

  return firebaseApp;
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseIdentity> {
  const decodedToken = await getAuth(getFirebaseApp()).verifyIdToken(token, true);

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
}
