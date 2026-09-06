import type {
  CreateRecurringTransactionInput,
  UpdateRecurringTransactionInput,
  RecurringTransactionDto,
  RecurringOccurrenceDto,
  PageDto,
  RecurringRunResultDto,
} from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';
export function listRecurring(
  page: number,
  status?: string,
  signal?: AbortSignal,
): Promise<PageDto<RecurringTransactionDto>> {
  return apiRequest(`/recurring-transactions${queryString({ page, pageSize: 20, status })}`, {
    signal,
  });
}
export function recurringHistory(
  id: string,
  page: number,
  signal?: AbortSignal,
): Promise<PageDto<RecurringOccurrenceDto>> {
  return apiRequest(
    `/recurring-transactions/${id}/occurrences${queryString({ page, pageSize: 20 })}`,
    { signal },
  );
}
export type RecurringAction =
  | { kind: 'create'; input: CreateRecurringTransactionInput }
  | { kind: 'update'; id: string; input: UpdateRecurringTransactionInput }
  | { kind: 'pause' | 'resume' | 'stop'; id: string }
  | { kind: 'run' };
export async function recurringAction(action: RecurringAction): Promise<unknown> {
  switch (action.kind) {
    case 'create':
      return apiRequest('/recurring-transactions', { method: 'POST', body: action.input });
    case 'update':
      return apiRequest(`/recurring-transactions/${action.id}`, {
        method: 'PATCH',
        body: action.input,
      });
    case 'stop':
      return apiRequest(`/recurring-transactions/${action.id}`, { method: 'DELETE' });
    case 'pause':
    case 'resume':
      return apiRequest(`/recurring-transactions/${action.id}/${action.kind}`, {
        method: 'POST',
        body: {},
      });
    case 'run':
      return apiRequest<RecurringRunResultDto>('/recurring-transactions/run-due', {
        method: 'POST',
        body: {},
      });
  }
}
export function runDueRecurring(): Promise<RecurringRunResultDto> {
  return apiRequest('/recurring-transactions/run-due', { method: 'POST', body: {} });
}
