import type { RequestHandler } from 'express';
import type { z } from 'zod';

interface ValidationSchemas {
  body?: z.ZodType<unknown, z.ZodTypeDef, unknown>;
  params?: z.ZodType<unknown, z.ZodTypeDef, unknown>;
  query?: z.ZodType<unknown, z.ZodTypeDef, unknown>;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (request, _response, next) => {
    request.validated = {
      body: schemas.body ? schemas.body.parse(request.body) : undefined,
      params: schemas.params ? schemas.params.parse(request.params) : undefined,
      query: schemas.query ? schemas.query.parse(request.query) : undefined,
    };
    next();
  };
}

export function validatedBody<T>(request: Express.Request): T {
  return request.validated?.body as T;
}

export function validatedParams<T>(request: Express.Request): T {
  return request.validated?.params as T;
}

export function validatedQuery<T>(request: Express.Request): T {
  return request.validated?.query as T;
}
