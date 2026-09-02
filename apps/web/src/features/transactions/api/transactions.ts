import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  TransactionDto,
  UpdateTransactionInput,
} from '@expense-tracker/contracts';
import { apiPageRequest, apiRequest, queryString } from '@/lib/api/http-client';

export type TransactionFilters = Partial<ListTransactionsQuery>;

export function listTransactions(filters: TransactionFilters) {
  return apiPageRequest<TransactionDto>(
    `/transactions${queryString({
      from: filters.from,
      to: filters.to,
      categoryId: filters.categoryId,
      accountId: filters.accountId,
      type: filters.type,
      minAmount: filters.minAmount,
      maxAmount: filters.maxAmount,
      search: filters.search,
      page: filters.page,
      pageSize: filters.pageSize,
      sortBy: filters.sortBy,
      sortDirection: filters.sortDirection,
    })}`,
  );
}

export function createTransaction(input: CreateTransactionInput): Promise<TransactionDto> {
  return apiRequest('/transactions', { method: 'POST', body: input });
}

export function updateTransaction(
  id: string,
  input: UpdateTransactionInput,
): Promise<TransactionDto> {
  return apiRequest(`/transactions/${id}`, { method: 'PATCH', body: input });
}

export function deleteTransaction(id: string): Promise<{ id: string; deleted: true }> {
  return apiRequest(`/transactions/${id}`, { method: 'DELETE' });
}
