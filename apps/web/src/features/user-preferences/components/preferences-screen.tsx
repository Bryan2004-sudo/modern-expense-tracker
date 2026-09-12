'use client';
import { ThemeSelector } from '@/features/theme/theme-selector';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateUserPreferencesSchema } from '@expense-tracker/contracts';
import type { UpdateUserPreferencesInput, UserPreferencesDto } from '@expense-tracker/contracts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice, LoadingState } from '@/components/ui/status';
import { PageHeading } from '@/features/shared/page-heading';
import { TimeZoneField } from '@/features/shared/time-zone-field';
import { useProfile } from '@/features/auth/hooks/use-profile';
import { apiRequest } from '@/lib/api/http-client';
export function PreferencesScreen() {
  const profile = useProfile();
  const queryClient = useQueryClient();
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const mutation = useMutation({
    mutationFn: (input: UpdateUserPreferencesInput) =>
      apiRequest<UserPreferencesDto>('/users/me/preferences', { method: 'PATCH', body: input }),
    onSuccess: async () => {
      await Promise.all(
        ['profile', 'budgets', 'analytics', 'insights', 'dashboard'].map((key) =>
          queryClient.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const parsed = updateUserPreferencesSchema.safeParse({
      timeZone: timeZone ?? profile.data?.timeZone ?? 'UTC',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Choose a valid time zone.');
      return;
    }
    try {
      await mutation.mutateAsync(parsed.data);
      setMessage('Time zone saved. Existing recurring schedules keep their own time zones.');
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Preferences could not be saved.');
    }
  }
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeading
        eyebrow="Your workspace"
        title="Preferences"
        description="Set the local calendar Ledgerly uses for current reporting periods and new recurring schedules."
      />
      <Card>
        <ThemeSelector />
      </Card>
      {profile.isPending ? (
        <LoadingState />
      ) : profile.isError ? (
        <Notice
          tone="error"
          message={profile.error?.message ?? 'The request could not be completed.'}
        />
      ) : (
        <Card>
          <form onSubmit={(event) => void submit(event)} className="space-y-5">
            <div>
              <p className="text-sm font-bold text-slate-900">
                Reporting currency: {profile.data?.baseCurrency}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Your existing records use this base currency. It is locked once financial records
                exist; changing it would reinterpret historical reports.
              </p>
            </div>
            <TimeZoneField
              id="preference-time-zone"
              value={timeZone ?? profile.data?.timeZone ?? 'UTC'}
              onChange={setTimeZone}
              disabled={mutation.isPending}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone)}
            >
              Use this device’s time zone
            </Button>
            <p className="text-xs leading-5 text-slate-500">
              This does not rewrite saved transaction dates or move existing schedules. To change an
              existing schedule’s zone, edit that schedule on the Recurring page.
            </p>
            {error ? <Notice tone="error" message={error} /> : null}
            {message ? (
              <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                {message}
              </p>
            ) : null}
            <div>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? 'Saving…' : 'Save preferences'}
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
