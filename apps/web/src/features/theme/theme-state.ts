export type ThemePreference = 'light' | 'dark' | 'system';
export const THEME_KEY = 'ledgerly-appearance';
export function normalizeTheme(value: unknown): ThemePreference {
  return value === 'light' || value === 'dark' ? value : 'system';
}
export function resolveTheme(preference: ThemePreference, systemDark: boolean): 'light' | 'dark' {
  return preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
}
// A constant, not user-supplied HTML. Runs before body paint; storage may be
// unavailable in privacy modes, in which case the system preference still works.
export const themeBootScript = `(function(){try{var v=localStorage.getItem('ledgerly-appearance');var d=v==='dark'||(v!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){if(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}})();`;
