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

interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

function isApiError(payload: unknown): payload is ApiErrorResponse {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'success' in payload &&
    (payload as { success?: unknown }).success === false &&
    'error' in payload
  );
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const currentUser = getFirebaseAuth().currentUser;
  if (!currentUser) {
    throw new ApiClientError('AUTHENTICATION_REQUIRED', 'Please sign in to continue.', 401);
  }

  const token = await currentUser.getIdToken();
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const requestOptions: RequestInit = {
    method: options.method,
    cache: options.cache,
    credentials: options.credentials,
    integrity: options.integrity,
    keepalive: options.keepalive,
    mode: options.mode,
    redirect: options.redirect,
    referrer: options.referrer,
    referrerPolicy: options.referrerPolicy,
    signal: options.signal,
    window: options.window,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  };
  const response = await fetch(`${API_URL}${path}`, requestOptions);

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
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

  return (payload as ApiSuccessResponse<T>).data;
}

export async function apiPageRequest<T>(
  path: string,
): Promise<{ items: T[]; meta: ApiPaginatedResponse<T>['meta'] }> {
  const currentUser = getFirebaseAuth().currentUser;
  if (!currentUser) {
    throw new ApiClientError('AUTHENTICATION_REQUIRED', 'Please sign in to continue.', 401);
  }

  const token = await currentUser.getIdToken();
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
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

  const page = payload as ApiPaginatedResponse<T>;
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
