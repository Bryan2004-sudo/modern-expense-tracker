import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoadingState } from '@/components/ui/status';
import { BudgetsScreen } from '@/features/budgets/components/budgets-screen';

export const metadata: Metadata = { title: 'Budgets | Ledgerly' };

export default function BudgetsPage() {
  // useSearchParams stays beneath Suspense so Next's production build can
  // prerender this route; month selection itself remains client-side.
  return (
    <Suspense fallback={<LoadingState label="Loading monthly budgets..." />}>
      <BudgetsScreen />
    </Suspense>
  );
}
