import type { DashboardSummaryDto } from '@expense-tracker/contracts';
import { apiRequest } from '@/lib/api/http-client';

export function getDashboardSummary(): Promise<DashboardSummaryDto> {
  return apiRequest('/dashboard');
}
