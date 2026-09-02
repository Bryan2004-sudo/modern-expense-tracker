import type { AuthenticatedUserDto } from '@expense-tracker/contracts';

declare global {
  namespace Express {
    interface Request {
      authenticatedUser?: AuthenticatedUserDto;
      validated?: {
        body?: unknown;
        params?: unknown;
        query?: unknown;
      };
    }
  }
}

export {};
