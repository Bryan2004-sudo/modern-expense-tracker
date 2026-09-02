import type { ApiFieldError } from '@expense-tracker/contracts';

export class AppError extends Error {
  public constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: ApiFieldError[],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
