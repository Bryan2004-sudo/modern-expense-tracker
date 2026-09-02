import type {
  ApiPaginatedResponse,
  ApiSuccessResponse,
  PaginationMeta,
} from '@expense-tracker/contracts';
import type { Response } from 'express';

export function respond<T>(response: Response, statusCode: number, data: T): void {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    requestId: response.locals.requestId as string,
  };
  response.status(statusCode).json(payload);
}

export function respondWithPage<T>(response: Response, data: T[], meta: PaginationMeta): void {
  const payload: ApiPaginatedResponse<T> = {
    success: true,
    data,
    meta,
    requestId: response.locals.requestId as string,
  };
  response.status(200).json(payload);
}
