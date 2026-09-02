export function formatMoney(value: string | number, currency: string): string {
  const amount = typeof value === 'number' ? value : Number(value);
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function todayIsoDate(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function accountTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    CASH: 'Cash',
    BANK: 'Bank',
    E_WALLET: 'E-wallet',
    CREDIT_CARD: 'Credit card',
  };
  return labels[type] ?? type;
}
