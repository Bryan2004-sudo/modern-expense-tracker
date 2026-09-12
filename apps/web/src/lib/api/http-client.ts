import type {
  ApiErrorResponse,
  ApiFieldError,
  ApiPaginatedResponse,
  ApiSuccessResponse,
} from '@expense-tracker/contracts';
import { getFirebaseAuth } from '../firebase/client';
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
export class ApiClientError extends Error {
  public constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: ApiFieldError[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}
interface ApiRequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: HeadersInit;
}
function isApiError(payload: unknown): payload is ApiErrorResponse {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'success' in payload &&
    (
      payload as {
        success?: unknown;
      }
    ).success === false &&
    'error' in payload
  );
}
function requestInit(options: ApiRequestOptions, token: string): RequestInit {
  const { body, headers: suppliedHeaders, ...requestOptions } = options;
  const headers = new Headers(suppliedHeaders);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  return {
    ...requestOptions,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  };
}
async function authenticatedFetch(
  path: string,
  options: ApiRequestOptions = {},
): Promise<Response> {
  const currentUser = getFirebaseAuth().currentUser;
  if (!currentUser) {
    throw new ApiClientError('AUTHENTICATION_REQUIRED', 'Please sign in to continue.', 401);
  }
  const send = async (forceRefresh: boolean): Promise<Response> => {
    const token = await currentUser.getIdToken(forceRefresh);
    const result = await fetch(`${API_URL}${path}`, requestInit(options, token));
    if (getFirebaseAuth().currentUser?.uid !== currentUser.uid)
      throw new ApiClientError(
        'SESSION_CHANGED',
        'The signed-in account changed. Please try again.',
        401,
      );
    return result;
  };
  let response = await send(false);
  // Retry once with a newly issued token. If the real problem is a Firebase
  // project mismatch, the second response preserves the API's clear message.
  if (response.status === 401) response = await send(true);
  return response;
}
async function parseErrorResponse(response: Response): Promise<never> {
  const payload: unknown = await response.json().catch(() => null);
  if (isApiError(payload)) {
    throw new ApiClientError(
      payload.error.code,
      payload.error.message,
      response.status,
      payload.error.details,
    );
  }
  throw new ApiClientError(
    'HTTP_ERROR',
    `The server returned status ${response.status}.`,
    response.status,
  );
}
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const response = await authenticatedFetch(path, options);
  if (!response.ok) return parseErrorResponse(response);
  const payload = (await response.json()) as ApiSuccessResponse<T>;
  return payload.data;
}
export async function apiPageRequest<T>(path: string): Promise<{
  items: T[];
  meta: ApiPaginatedResponse<T>['meta'];
}> {
  const response = await authenticatedFetch(path);
  if (!response.ok) return parseErrorResponse(response);
  const page = (await response.json()) as ApiPaginatedResponse<T>;
  return { items: page.data, meta: page.meta };
}
export function queryString(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== '') params.set(key, String(value));
  });
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}
export async function apiDownload(path: string, signal?: AbortSignal): Promise<Blob> {
  const response = await authenticatedFetch(path, { signal, cache: 'no-store' });
  if (!response.ok) return parseErrorResponse(response);
  const type = response.headers.get('content-type') ?? '';
  if (
    !type.includes('application/pdf') &&
    !type.includes('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  ) {
    throw new ApiClientError(
      'REPORT_RESPONSE_INVALID',
      'The API did not return a report file.',
      502,
    );
  }
  return response.blob();
}
