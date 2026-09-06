import express from 'express';
import type { RequestHandler } from 'express';
import request from 'supertest';
import { AnalyticsService } from '../src/modules/analytics/analytics.service';
import { createAnalyticsRouter } from '../src/modules/analytics/analytics.routes';
import { createRecurringJobRouter } from '../src/jobs/recurring.routes';
import { errorHandler } from '../src/middleware/error-handler';
import { requestId } from '../src/middleware/request-id';
const ownerId = '11111111-1111-4111-8111-111111111111';
const authenticate: RequestHandler = (req, _res, next) => {
  req.authenticatedUser = {
    id: ownerId,
    email: 'test@example.invalid',
    displayName: 'Test',
    photoUrl: null,
    baseCurrency: 'PHP',
    timeZone: 'Asia/Manila',
    createdAt: new Date().toISOString(),
  };
  next();
};
describe('analytics and job HTTP boundaries', () => {
  function analytics() {
    const aggregate = jest.fn().mockResolvedValue([]);
    const app = express();
    app.use(requestId, express.json(), authenticate);
    app.use('/analytics', createAnalyticsRouter(new AnalyticsService({ aggregate })));
    app.use(errorHandler);
    return { app, aggregate };
  }
  it('validates query and returns a consistent result', async () => {
    const { app, aggregate } = analytics();
    const result = await request(app).get('/analytics/overview?period=WEEKLY&date=2026-09-05');
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      success: true,
      data: { period: 'WEEKLY', transactionCount: 0 },
    });
    expect(aggregate.mock.calls[0][0]).toBe(ownerId);
  });
  it('rejects an arbitrary owner override in query', async () => {
    const { app, aggregate } = analytics();
    const result = await request(app).get('/analytics/overview?userId=other');
    expect(result.status).toBe(422);
    expect(aggregate).not.toHaveBeenCalled();
  });
  it('rejects an invalid reporting period without hitting persistence', async () => {
    const { app, aggregate } = analytics();
    expect((await request(app).get('/analytics/overview?period=HOURLY')).status).toBe(422);
    expect(aggregate).not.toHaveBeenCalled();
  });
  it('external job does not accept a user session instead of the server secret', async () => {
    const run = jest
      .fn()
      .mockResolvedValue({ generated: 0, failed: 0, skipped: 0, processed: 0, hasMore: false });
    const app = express();
    app.use(requestId, express.json());
    app.use('/jobs', createRecurringJobRouter({ run }, 's'.repeat(48)));
    app.use(errorHandler);
    const denied = await request(app)
      .post('/jobs/recurring-transactions')
      .set('Authorization', 'Bearer firebase-user-token')
      .send({});
    expect(denied.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
    const accepted = await request(app)
      .post('/jobs/recurring-transactions')
      .set('Authorization', `Bearer ${'s'.repeat(48)}`)
      .send({});
    expect(accepted.status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
