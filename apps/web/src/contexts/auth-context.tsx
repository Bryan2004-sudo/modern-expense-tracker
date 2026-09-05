'use client';

import { useQueryClient } from '@tanstack/react-query';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getFirebaseAuth } from '@/lib/firebase/client';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let previousUid: string | null | undefined;
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onAuthStateChanged(
        getFirebaseAuth(),
        (nextUser) => {
          const nextUid = nextUser?.uid ?? null;
          // Drop financial/profile caches before publishing a different identity.
          if (nextUid !== previousUid) {
            queryClient.clear();
            previousUid = nextUid;
          }
          setUser(nextUser);
          setLoading(false);
        },
        () => {
          queryClient.clear();
          setUser(null);
          setLoading(false);
        },
      );
    } catch {
      setLoading(false);
    }
    return () => unsubscribe?.();
  }, [queryClient]);

  const value = useMemo(() => ({ user, loading }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
