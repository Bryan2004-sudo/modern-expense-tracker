'use client';

import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
import { FirebaseError } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { LoaderCircle, WalletCards } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/status';
import { apiRequest } from '@/lib/api/http-client';
import { getFirebaseAuth } from '@/lib/firebase/client';

type AuthMode = 'login' | 'signup';

function readableFirebaseError(error: unknown): string {
  if (!(error instanceof FirebaseError)) {
    return error instanceof Error ? error.message : 'Authentication could not be completed.';
  }

  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'An account already uses this email address.',
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/popup-closed-by-user': 'Google sign-in was closed before it finished.',
    'auth/too-many-requests': 'Too many attempts were made. Try again later.',
    'auth/weak-password': 'Use a stronger password with at least eight characters.',
  };
  return messages[error.code] ?? 'Authentication could not be completed. Please try again.';
}

export function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === 'signup';

  async function finishAuthentication(): Promise<void> {
    await apiRequest<AuthenticatedUserDto>('/auth/me');
    router.replace('/dashboard');
    router.refresh();
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError('');

    if (isSignup && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password with at least eight characters.');
      return;
    }

    setSubmitting(true);
    try {
      const auth = getFirebaseAuth();
      if (isSignup) {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: displayName.trim() });
        await credential.user.getIdToken(true);
      } else {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);

        await credential.user.getIdToken(true);
      }
      await finishAuthentication();
    } catch (caught: unknown) {
      setError(readableFirebaseError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn(): Promise<void> {
    setError('');
    setSubmitting(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await signInWithPopup(getFirebaseAuth(), provider);

      await credential.user.getIdToken(true);
      await finishAuthentication();
    } catch (caught: unknown) {
      setError(readableFirebaseError(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[0.9fr_1.1fr]">
      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <Link className="mb-10 inline-flex items-center gap-2 font-bold text-slate-950" href="/">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
              <WalletCards className="h-5 w-5" />
            </span>
            Ledgerly
          </Link>
          <h1 className="text-3xl font-black tracking-tight text-slate-950">
            {isSignup ? 'Create your account' : 'Welcome back'}
          </h1>
          <p className="mt-2 text-slate-500">
            {isSignup
              ? 'Start organizing your accounts and transactions.'
              : 'Sign in to continue to your financial dashboard.'}
          </p>

          <div className="mt-8">
            <Button
              className="w-full"
              disabled={submitting}
              onClick={handleGoogleSignIn}
              variant="secondary"
            >
              <GoogleMark /> Continue with Google
            </Button>
            <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span className="h-px flex-1 bg-slate-200" /> or use email{' '}
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </div>

          <form className="space-y-4" onSubmit={handleEmailSubmit}>
            {isSignup ? (
              <Field htmlFor="displayName" label="Full name">
                <Input
                  id="displayName"
                  onChange={(event) => setDisplayName(event.target.value)}
                  required
                  value={displayName}
                />
              </Field>
            ) : null}
            <Field htmlFor="email" label="Email address">
              <Input
                autoComplete="email"
                id="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </Field>
            <Field
              htmlFor="password"
              label="Password"
              hint={isSignup ? 'Use at least eight characters.' : undefined}
            >
              <Input
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                id="password"
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </Field>
            {isSignup ? (
              <Field htmlFor="confirmPassword" label="Confirm password">
                <Input
                  autoComplete="new-password"
                  id="confirmPassword"
                  minLength={8}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type="password"
                  value={confirmPassword}
                />
              </Field>
            ) : null}
            {error ? <Notice message={error} tone="error" /> : null}
            <Button className="w-full" disabled={submitting} type="submit">
              {submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
              {isSignup ? 'Create account' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            {isSignup ? 'Already have an account?' : 'New to Ledgerly?'}{' '}
            <Link
              className="font-bold text-brand-700 hover:text-brand-800"
              href={isSignup ? '/login' : '/signup'}
            >
              {isSignup ? 'Sign in' : 'Create one'}
            </Link>
          </p>
        </div>
      </section>

      <aside className="hidden items-center justify-center overflow-hidden bg-slate-950 p-12 text-white lg:flex">
        <div className="max-w-lg">
          <p className="text-sm font-bold uppercase tracking-[0.25em] text-brand-300">
            Clear financial records
          </p>
          <h2 className="mt-5 text-5xl font-black leading-tight">
            Know what changed, where it moved, and what remains.
          </h2>
          <p className="mt-6 text-lg leading-8 text-slate-300">
            Income, expenses, and account-to-account transfers are modeled separately so your
            reports stay trustworthy.
          </p>
        </div>
      </aside>
    </main>
  );
}

function GoogleMark() {
  return (
    <span
      aria-hidden="true"
      className="grid h-5 w-5 place-items-center rounded-full bg-white text-xs font-black text-blue-600 shadow-sm"
    >
      G
    </span>
  );
}
