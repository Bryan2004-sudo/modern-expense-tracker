import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from './theme-provider';
import { ThemeSelector } from './theme-selector';
import { normalizeTheme, resolveTheme, THEME_KEY } from './theme-state';
afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});
it('normalizes malformed persisted preferences', () => {
  expect(normalizeTheme('<script>')).toBe('system');
  expect(resolveTheme('system', true)).toBe('dark');
});
it('saves a browser-only appearance choice and updates the root class', async () => {
  render(
    <ThemeProvider>
      <ThemeSelector />
    </ThemeProvider>,
  );
  fireEvent.change(screen.getByLabelText('Appearance'), { target: { value: 'dark' } });
  await waitFor(() => expect(document.documentElement).toHaveClass('dark'));
  expect(localStorage.getItem(THEME_KEY)).toBe('dark');
  fireEvent.change(screen.getByLabelText('Appearance'), { target: { value: 'light' } });
  await waitFor(() => expect(document.documentElement).not.toHaveClass('dark'));
});
