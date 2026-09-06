'use client';

import {
  LayoutDashboard,
  Menu,
  Tags,
  SlidersHorizontal,
  WalletCards,
  X,
  ArrowLeftRight,
  LogOut,
  Repeat2,
  Target,
  ChartNoAxesCombined,
  Settings2,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/status';
import { useAuth } from '@/contexts/auth-context';
import { getFirebaseAuth } from '@/lib/firebase/client';
import { cn } from '@/lib/utils/cn';
import { useUiStore } from '@/stores/ui-store';

const navigation = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { href: '/accounts', label: 'Accounts', icon: WalletCards },
  { href: '/categories', label: 'Categories', icon: Tags },
  { href: '/budgets', label: 'Budgets', icon: SlidersHorizontal },
  { href: '/recurring', label: 'Recurring', icon: Repeat2 },
  { href: '/savings-goals', label: 'Savings goals', icon: Target },
  { href: '/analytics', label: 'Reports & charts', icon: ChartNoAxesCombined },
  { href: '/settings', label: 'Preferences', icon: Settings2 },
];

export function ProtectedShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const navigationOpen = useUiStore((state) => state.mobileNavigationOpen);
  const closeNavigation = useUiStore((state) => state.closeMobileNavigation);
  const toggleNavigation = useUiStore((state) => state.toggleMobileNavigation);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, router, user]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center">
        <LoadingState label="Checking your session..." />
      </div>
    );
  }
  if (!user) return null;

  async function logout(): Promise<void> {
    await signOut(getFirebaseAuth());
    router.replace('/login');
  }

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17rem_1fr]">
      {navigationOpen ? (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={closeNavigation}
        />
      ) : null}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-72 -translate-x-full flex-col bg-slate-950 px-4 py-5 text-white transition-transform lg:static lg:w-auto lg:translate-x-0',
          navigationOpen && 'translate-x-0',
        )}
      >
        <div className="flex items-center justify-between px-2">
          <Link
            className="flex items-center gap-2 font-bold"
            href="/dashboard"
            onClick={closeNavigation}
          >
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500">
              <WalletCards className="h-5 w-5" />
            </span>
            Ledgerly
          </Link>
          <Button
            aria-label="Close navigation"
            className="text-slate-300 lg:hidden"
            onClick={closeNavigation}
            size="sm"
            variant="ghost"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
        <nav className="mt-7 min-h-0 flex-1 space-y-1 overflow-y-auto">
          {navigation.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white',
                  active && 'bg-white/10 text-white',
                )}
                href={item.href}
                key={item.href}
                onClick={closeNavigation}
              >
                <Icon className="h-5 w-5" /> {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-2xl bg-white/5 p-3 mt-4">
          <p className="truncate text-sm font-semibold">{user.displayName ?? 'Ledgerly user'}</p>
          <p className="truncate text-xs text-slate-400">{user.email}</p>
          <Button
            className="mt-3 w-full justify-start text-slate-300 hover:text-white"
            onClick={logout}
            size="sm"
            variant="ghost"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:hidden">
          <Button aria-label="Open navigation" onClick={toggleNavigation} size="sm" variant="ghost">
            <Menu className="h-5 w-5" />
          </Button>
          <p className="font-bold text-slate-900">Ledgerly</p>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
