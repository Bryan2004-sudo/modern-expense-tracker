'use client';
import { useId } from 'react';
import { Select } from '@/components/ui/select';
import { useTheme } from './theme-provider';
import { normalizeTheme } from './theme-state';
export function ThemeSelector({ compact = false }: { compact?: boolean }) {
  const id = useId();
  const theme = useTheme();
  return (
    <div className={compact ? 'space-y-1' : 'space-y-2'}>
      <label htmlFor={id} className="text-sm font-semibold">
        Appearance
      </label>
      <Select
        id={id}
        value={theme.preference}
        onChange={(event) => theme.setPreference(normalizeTheme(event.target.value))}
        aria-label="Appearance"
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="system">System</option>
      </Select>
      {!compact ? (
        <p className="text-xs text-slate-500">
          Saved on this browser only. System follows your device’s appearance setting.
        </p>
      ) : null}
    </div>
  );
}
