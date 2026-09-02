import { ArrowRight, Layers3, LockKeyhole, WalletCards } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MoneyAmount } from '@/components/ui/money-amount';
import type { MoneySign } from '@/components/ui/money-amount';

export default function HomePage() {
  return (
    <main className="min-h-screen px-5 py-6 sm:px-8 lg:px-12">
      <nav className="mx-auto flex max-w-7xl items-center justify-between">
        <Link className="flex items-center gap-2 font-bold text-slate-950" href="/">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
            <WalletCards className="h-5 w-5" />
          </span>
          Ledgerly
        </Link>
        <div className="flex items-center gap-2">
          <Link
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white"
            href="/login"
          >
            Sign in
          </Link>
          <Link
            className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            href="/signup"
          >
            Create account
          </Link>
        </div>
      </nav>

      <section className="mx-auto grid min-h-[calc(100vh-6rem)] max-w-7xl items-center gap-14 py-16 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <span className="inline-flex rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-800">
            Your money, clearly organized
          </span>
          <h1 className="mt-6 max-w-3xl text-5xl font-black leading-[1.05] tracking-tight text-slate-950 sm:text-6xl">
            Make every peso, dollar, or euro easier to understand.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-600">
            Track balances across cash, banks, e-wallets, and credit cards without turning your
            finances into another spreadsheet.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-bold text-white hover:bg-brand-700"
              href="/signup"
            >
              Start tracking free <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              className="inline-flex min-h-12 items-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              href="/login"
            >
              Open my dashboard
            </Link>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            <Feature
              icon={<Layers3 className="h-5 w-5" />}
              title="Multiple accounts"
              text="See where money is held or owed."
            />
            <Feature
              icon={<WalletCards className="h-5 w-5" />}
              title="Clean records"
              text="Income, expenses, and transfers stay accurate."
            />
            <Feature
              icon={<LockKeyhole className="h-5 w-5" />}
              title="Private by design"
              text="Firebase authentication protects each profile."
            />
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-xl">
          <div className="absolute -inset-5 -z-10 rounded-[2.5rem] bg-gradient-to-br from-brand-200/60 to-sky-200/40 blur-2xl" />
          <div className="rounded-[2rem] border border-white/80 bg-white/90 p-5 shadow-2xl backdrop-blur sm:p-7">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">Total balance</p>
                <MoneyAmount
                  className="mt-1 block text-4xl font-black tracking-tight text-slate-950"
                  currency="PHP"
                  value={82430.25}
                />
              </div>
              <span className="rounded-xl bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700">
                All accounts
              </span>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <Metric amount={48500} label="Income" tone="text-emerald-700" />
              <Metric amount={21745.5} label="Expenses" tone="text-rose-700" />
            </div>
            <div className="mt-6 space-y-3">
              {[
                {
                  title: 'Salary',
                  subtitle: 'Main Bank',
                  amount: 35000,
                  sign: 'positive' as MoneySign,
                },
                {
                  title: 'Groceries',
                  subtitle: 'Credit Card',
                  amount: 2180.25,
                  sign: 'negative' as MoneySign,
                },
                {
                  title: 'Transfer',
                  subtitle: 'Bank → E-wallet',
                  amount: 3000,
                  sign: 'none' as MoneySign,
                },
              ].map(({ title, subtitle, amount, sign }) => (
                <div
                  className="flex items-center justify-between rounded-2xl border border-slate-100 p-4"
                  key={title}
                >
                  <div>
                    <p className="font-semibold text-slate-800">{title}</p>
                    <p className="text-sm text-slate-500">{subtitle}</p>
                  </div>
                  <MoneyAmount
                    className="text-sm font-bold text-slate-800"
                    currency="PHP"
                    sign={sign}
                    value={amount}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function Feature({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4">
      <span className="text-brand-700">{icon}</span>
      <p className="mt-3 font-bold text-slate-900">{title}</p>
      <p className="mt-1 text-sm leading-6 text-slate-500">{text}</p>
    </div>
  );
}

function Metric({ amount, label, tone }: { amount: number; label: string; tone: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <MoneyAmount
        className={`mt-1 block text-lg font-black ${tone}`}
        currency="PHP"
        value={amount}
      />
    </div>
  );
}
