import { themeBootScript } from '@/features/theme/theme-state';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';
export const metadata: Metadata = {
  title: {
    default: 'Ledgerly | Modern Expense Tracker',
    template: '%s | Ledgerly',
  },
  description: 'A production-quality personal finance tracker for accounts and transactions.',
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
