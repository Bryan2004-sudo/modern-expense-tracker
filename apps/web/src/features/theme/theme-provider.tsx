'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { normalizeTheme, resolveTheme, THEME_KEY } from './theme-state';
import type { ThemePreference } from './theme-state';
const ThemeContext = createContext<{
  preference: ThemePreference;
  resolved: 'light' | 'dark';
  setPreference: (value: ThemePreference) => void;
}>({ preference: 'system', resolved: 'light', setPreference: () => {} });
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setValue] = useState<ThemePreference>('system');
  const [systemDark, setSystemDark] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      setValue(normalizeTheme(localStorage.getItem(THEME_KEY)));
    } catch {
      /* Browser-local preference is optional. */
    }
    const query =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    setSystemDark(query?.matches ?? false);
    const change = () => setSystemDark(query?.matches ?? false);
    query?.addEventListener('change', change);
    const storage = (event: StorageEvent) => {
      if (event.key === THEME_KEY || event.key === null) setValue(normalizeTheme(event.newValue));
    };
    window.addEventListener('storage', storage);
    setReady(true);
    return () => {
      query?.removeEventListener('change', change);
      window.removeEventListener('storage', storage);
    };
  }, []);
  const resolved = resolveTheme(preference, systemDark);
  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    document.documentElement.style.colorScheme = resolved;
  }, [resolved, ready]);
  function setPreference(value: ThemePreference) {
    setValue(value);
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch {
      /* Keep the in-memory selection. */
    }
  }
  return (
    <ThemeContext.Provider value={{ preference, resolved, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}
export function useTheme() {
  return useContext(ThemeContext);
}
