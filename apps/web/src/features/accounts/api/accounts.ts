import type {
  AccountDto,
  CreateAccountInput,
  DeleteAccountResultDto,
  UpdateAccountInput,
} from '@expense-tracker/contracts';
import { apiRequest, queryString } from '@/lib/api/http-client';

export function listAccounts(includeArchived = false): Promise<AccountDto[]> {
  return apiRequest(`/accounts${queryString({ includeArchived })}`);
}

export function createAccount(input: CreateAccountInput): Promise<AccountDto> {
  return apiRequest('/accounts', { method: 'POST', body: input });
}

export function updateAccount(id: string, input: UpdateAccountInput): Promise<AccountDto> {
  return apiRequest(`/accounts/${id}`, { method: 'PATCH', body: input });
}

export function deleteAccount(id: string): Promise<DeleteAccountResultDto> {
  return apiRequest(`/accounts/${id}`, { method: 'DELETE' });
}
