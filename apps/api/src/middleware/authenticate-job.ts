import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { AppError } from '../shared/errors/app-error';
export function jobTokenMatches(secret: string, authorization: string | undefined): boolean {
  if (!secret || secret.length < 32 || !authorization || authorization.length > 1024) return false;
  const match = /^Bearer ([^\s]+)$/.exec(authorization);
  if (!match) return false;
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(secret), hash(match[1]));
}
export function authenticateJob(secret: string | undefined): RequestHandler {
  return (request, _response, next) => {
    if (!secret)
      return next(
        new AppError(503, 'SCHEDULED_JOB_DISABLED', 'External scheduling is not configured.'),
      );
    if (!jobTokenMatches(secret, request.get('authorization')))
      return next(new AppError(401, 'INVALID_JOB_TOKEN', 'Job authentication is required.'));
    next();
  };
}
