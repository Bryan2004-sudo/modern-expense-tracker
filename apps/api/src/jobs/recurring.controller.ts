import type { Request, Response } from 'express';
import { respond } from '../shared/http/respond';
import type { RecurringProcessor } from '../modules/recurring-transactions/recurring.processor';
export class RecurringJobController {
  private running: ReturnType<RecurringProcessor['run']> | null = null;
  public constructor(private readonly processor: Pick<RecurringProcessor, 'run'>) {}
  public async run(_request: Request, response: Response): Promise<void> {
    // Coalesce overlapping triggers in this process. PostgreSQL locks also
    // protect concurrent workers on other instances.
    const task = this.running ?? this.processor.run(undefined, 50);
    this.running = task;
    try {
      respond(response, 200, await task);
    } finally {
      if (this.running === task) this.running = null;
    }
  }
}
