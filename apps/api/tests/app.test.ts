import type { RequestHandler } from 'express';
import request from 'supertest';
import { createApp } from '../src/app';

const authenticated: RequestHandler = (req, _res, next) => {
  req.authenticatedUser = {
    id: 'd2c91b76-7dda-458e-87bb-e492eeb3e19f',
    email: 'student@example.com',
    displayName: 'Portfolio Student',
    photoUrl: null,
    baseCurrency: 'PHP',
    timeZone: 'Asia/Manila',
    createdAt: '2026-08-31T00:00:00.000Z',
  };
  next();
};

describe('Expense Tracker API shell', () => {
  it('returns a health response with a request ID', async () => {
    const response = await request(createApp({ authenticate: authenticated })).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: 'ok',
      service: 'expense-tracker-api',
    });
    expect(response.body.requestId).toEqual(expect.any(String));
  });

  it('uses the consistent error shape for unknown routes', async () => {
    const response = await request(createApp({ authenticate: authenticated })).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
      },
    });
    expect(response.body.requestId).toEqual(expect.any(String));
  });

  it('returns the authenticated local profile', async () => {
    const response = await request(createApp({ authenticate: authenticated })).get(
      '/api/v1/auth/me',
    );

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      email: 'student@example.com',
      baseCurrency: 'PHP',
    });
  });
});
