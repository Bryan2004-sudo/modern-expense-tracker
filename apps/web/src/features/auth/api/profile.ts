import type { AuthenticatedUserDto } from '@expense-tracker/contracts';
import { apiRequest } from '@/lib/api/http-client';

export function getProfile(): Promise<AuthenticatedUserDto> {
  return apiRequest('/auth/me');
}
