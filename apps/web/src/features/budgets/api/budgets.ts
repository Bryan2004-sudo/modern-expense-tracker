import type {
  BudgetDto,
  BudgetSummaryDto,
  CreateBudgetInput,
  DeleteBudgetResultDto,
  UpdateBudgetInput,
} from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';

export function getBudgetSummary(month: string, signal?: AbortSignal): Promise<BudgetSummaryDto> {
  return apiRequest(`/budgets/summary${queryString({ month })}`, { signal });
}
export function createBudget(input: CreateBudgetInput): Promise<BudgetDto> {
  return apiRequest('/budgets', { method: 'POST', body: input });
}
export function updateBudget(id: string, input: UpdateBudgetInput): Promise<BudgetDto> {
  return apiRequest(`/budgets/${id}`, { method: 'PATCH', body: input });
}
export function deleteBudget(id: string): Promise<DeleteBudgetResultDto> {
  return apiRequest(`/budgets/${id}`, { method: 'DELETE' });
}
