import type {
  CreateSavingsGoalInput,
  UpdateSavingsGoalInput,
  CreateSavingsContributionInput,
  SavingsGoalDto,
  SavingsGoalContributionDto,
  EligibleSavingsTransferDto,
  PageDto,
} from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';
export function listSavings(
  includeArchived: boolean,
  signal?: AbortSignal,
): Promise<SavingsGoalDto[]> {
  return apiRequest(`/savings-goals${queryString({ includeArchived })}`, { signal });
}
export function savingsHistory(
  id: string,
  page: number,
  signal?: AbortSignal,
): Promise<PageDto<SavingsGoalContributionDto>> {
  return apiRequest(`/savings-goals/${id}/contributions${queryString({ page, pageSize: 20 })}`, {
    signal,
  });
}
export function eligibleTransfers(
  page: number,
  signal?: AbortSignal,
): Promise<PageDto<EligibleSavingsTransferDto>> {
  return apiRequest(`/savings-goals/eligible-transfers${queryString({ page, pageSize: 20 })}`, {
    signal,
  });
}
export type SavingsAction =
  | { kind: 'create'; input: CreateSavingsGoalInput }
  | { kind: 'update'; id: string; input: UpdateSavingsGoalInput }
  | { kind: 'archive'; id: string }
  | { kind: 'contribute'; id: string; input: CreateSavingsContributionInput }
  | { kind: 'link'; id: string; transactionId: string }
  | { kind: 'remove'; id: string; contributionId: string };
export async function savingsAction(action: SavingsAction): Promise<unknown> {
  switch (action.kind) {
    case 'create':
      return apiRequest('/savings-goals', { method: 'POST', body: action.input });
    case 'update':
      return apiRequest(`/savings-goals/${action.id}`, { method: 'PATCH', body: action.input });
    case 'archive':
      return apiRequest(`/savings-goals/${action.id}`, { method: 'DELETE' });
    case 'contribute':
      return apiRequest(`/savings-goals/${action.id}/contributions`, {
        method: 'POST',
        body: action.input,
      });
    case 'link':
      return apiRequest(`/savings-goals/${action.id}/link-transfer`, {
        method: 'POST',
        body: { transactionId: action.transactionId },
      });
    case 'remove':
      return apiRequest(`/savings-goals/${action.id}/contributions/${action.contributionId}`, {
        method: 'DELETE',
      });
  }
}
