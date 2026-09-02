import type { RequestHandler } from 'express';
import { AppError } from '../shared/errors/app-error';

export const notFound: RequestHandler = (request, _response, next) => {
  next(
    new AppError(
      404,
      'ROUTE_NOT_FOUND',
      `No API route matches ${request.method} ${request.originalUrl}.`,
    ),
  );
};
