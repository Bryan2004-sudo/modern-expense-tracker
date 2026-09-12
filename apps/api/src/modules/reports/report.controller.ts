import type { Request, Response } from 'express';
import type { ExportReportQuery } from '@expense-tracker/contracts';
import { requireAuthenticatedUser } from '../../middleware/authenticate';
import { validatedQuery } from '../../middleware/validate';
import type { ReportService } from './report.service';
export class ReportController {
  public constructor(private readonly service: ReportService) {}
  public async export(request: Request, response: Response): Promise<void> {
    const file = await this.service.export(
      requireAuthenticatedUser(request),
      validatedQuery<ExportReportQuery>(request),
    );
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('Content-Type', file.mime);
    response.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    response.status(200).send(file.bytes);
  }
}
