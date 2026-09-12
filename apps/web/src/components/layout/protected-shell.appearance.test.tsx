import { render, screen, within } from '@testing-library/react';
import { ProtectedShell } from './protected-shell';

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ replace: jest.fn() }),
}));
jest.mock('@/contexts/auth-context', () => {
  const user = { uid: 'synthetic-user', displayName: 'Test user', email: 'test@example.invalid' };
  return { useAuth: () => ({ user, loading: false }) };
});
jest.mock('@/features/assistant/components/assistant-panel', () => ({
  AssistantPanel: () => <button type="button">Ask Ledgerly</button>,
}));
jest.mock('@/lib/firebase/client', () => ({ getFirebaseAuth: jest.fn() }));
jest.mock('firebase/auth', () => ({ signOut: jest.fn() }));

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
});

it('keeps Preferences navigation but removes the sidebar Appearance control', () => {
  render(
    <ProtectedShell>
      <p>Dashboard content</p>
    </ProtectedShell>,
  );
  const sidebar = screen.getByRole('complementary', { name: 'Main navigation' });
  expect(within(sidebar).getByRole('link', { name: 'Preferences' })).toHaveAttribute(
    'href',
    '/settings',
  );
  expect(within(sidebar).queryByLabelText('Appearance')).not.toBeInTheDocument();
  expect(within(sidebar).queryByRole('combobox')).not.toBeInTheDocument();
  expect(within(sidebar).getByRole('button', { name: /sign out/i })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Ask Ledgerly' })).toHaveLength(1);
});

it('preserves the unique page and assistant keys', () => {
  const errors = jest.spyOn(console, 'error');
  try {
    render(
      <ProtectedShell>
        <p>Dashboard content</p>
      </ProtectedShell>,
    );
    const duplicates = errors.mock.calls.filter((call) => String(call[0]).includes('same key'));
    expect(duplicates).toHaveLength(0);
  } finally {
    errors.mockRestore();
  }
});
