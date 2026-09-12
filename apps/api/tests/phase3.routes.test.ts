import express from 'express';
import request from 'supertest';
import { createReportRouter } from '../src/modules/reports/report.routes';
import { createInsightsRouter } from '../src/modules/insights/insights.routes';
import { ReportService } from '../src/modules/reports/report.service';
import { InsightsService } from '../src/modules/insights/insights.service';
import { errorHandler } from '../src/middleware/error-handler';
jest.mock('../src/infrastructure/database/prisma', () => ({ getPrisma: jest.fn() }));
function app() {
  const api = express();
  api.use((_req, res, next) => {
    res.locals.requestId = 'phase3-test';
    next();
  });
  // Missing authenticatedUser must stay a 401: never let query parameters select an owner.
  api.use(
    '/reports',
    createReportRouter(new ReportService({ list: jest.fn() }, { render: jest.fn() })),
  );
  api.use('/insights', createInsightsRouter(new InsightsService({ compare: jest.fn() })));
  api.use(errorHandler);
  return api;
}
it('rejects export without an authenticated user', async () => {
  expect((await request(app()).get('/reports/export?format=PDF')).status).toBe(401);
});
it('rejects arbitrary owners, formats, and ranges through Zod', async () => {
  for (const query of [
    'format=HTML',
    'format=PDF&userId=another-user',
    'format=XLSX&includeNotes=1',
    'format=PDF&period=DAILY',
    'format=PDF&date=2026-02-30',
  ]) {
    expect((await request(app()).get(`/reports/export?${query}`)).status).toBe(422);
  }
});
it('rejects unauthenticated insights', async () => {
  expect((await request(app()).get('/insights')).status).toBe(401);
});
