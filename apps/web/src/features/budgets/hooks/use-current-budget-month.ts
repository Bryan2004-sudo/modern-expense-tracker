'use client';

import { useEffect, useState } from 'react';
import { currentBudgetMonth } from '../utils/budget-display';

export function useCurrentBudgetMonth(timeZone = 'UTC'): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    // Roll over even when the dashboard is left open across local midnight.
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  return currentBudgetMonth(timeZone, now);
}
