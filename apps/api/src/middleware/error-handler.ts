import type { ApiErrorResponse, ApiFieldError } from '@expense-tracker/contracts';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { getEnvironment } from '../config/environment';
import { AppError } from '../shared/errors/app-error';

interface ErrorWithCode {
  code: string;
  meta?: unknown;
}

function hasErrorCode(error: unknown): error is ErrorWithCode {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'string'
  );
}

function zodDetails(error: ZodError): ApiFieldError[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : undefined,
    message: issue.message,
  }));
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const requestId = (response.locals.requestId as string | undefined) ?? 'unknown';
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred.';
  let details: ApiFieldError[] | undefined;

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error instanceof ZodError) {
    statusCode = 422;
    code = 'VALIDATION_ERROR';
    message = 'The request contains invalid data.';
    details = zodDetails(error);
  } else if (hasErrorCode(error)) {
    if (error.code === 'P2002') {
      statusCode = 409;
      code = 'DUPLICATE_RESOURCE';
      message = 'A record with the same unique value already exists.';
    } else if (error.code === 'P2025') {
      statusCode = 404;
      code = 'RESOURCE_NOT_FOUND';
      message = 'The requested record was not found.';
    }
  }

  if (statusCode >= 500 && getEnvironment().NODE_ENV !== 'test') {
    console.error(`[${requestId}]`, error);
  }

  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
    requestId,
  };

  response.status(statusCode).json(payload);
};
