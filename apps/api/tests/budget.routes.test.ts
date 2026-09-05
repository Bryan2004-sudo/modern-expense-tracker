import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middleware/error-handler';
import { requestId } from '../src/middleware/request-id';
import { createBudgetRouter } from '../src/modules/budgets/budget.routes';
import { BudgetService } from '../src/modules/budgets/budget.service';
import type { BudgetRepository } from '../src/modules/budgets/budget.types';
import {
  budgetCategory,
  budgetCategoryId,
  budgetId,
  budgetOwner,
  budgetRecord,
  budgetRepositoryMock,
} from './helpers/budget.fixtures';

function app(repository: BudgetRepository, signedIn = true, userId = budgetOwner.id) {
  const application = express();
  application.use(requestId, express.json());
  const authenticate: RequestHandler = (req, _res, next) => {
    if (signedIn)
      req.authenticatedUser = {
        id: userId,
        email: 'test@example.com',
        displayName: 'Test',
        photoUrl: null,
        baseCurrency: 'PHP',
        timeZone: 'Asia/Manila',
        createdAt: '2026-09-01T00:00:00Z',
      };
    next();
  };
  application.use(
    '/api/v1/budgets',
    authenticate,
    createBudgetRouter(new BudgetService(repository)),
  );
  application.use(errorHandler);
  return application;
}

describe('budget REST API (Supertest with mocked persistence)', () => {
  it('requires an authenticated user', async () => {
    const repository = budgetRepositoryMock();
    const response = await request(app(repository, false)).get('/api/v1/budgets?month=2026-09');
    expect(response.status).toBe(401);
    expect(repository.findMonth).not.toHaveBeenCalled();
  });
  it('serves /summary before /:id and returns the consistent envelope', async () => {
    const response = await request(app(budgetRepositoryMock())).get(
      '/api/v1/budgets/summary?month=2026-09',
    );
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: { month: '2026-09', currencyCode: 'PHP', items: [] },
      requestId: expect.any(String),
    });
  });
  it('lists progress and retrieves an owned budget', async () => {
    const repository = budgetRepositoryMock();
    repository.findMonth.mockResolvedValue({ budgets: [budgetRecord()], spending: [] });
    repository.findById.mockResolvedValue(budgetRecord());
    const api = app(repository);
    const list = await request(api).get('/api/v1/budgets?month=2026-09');
    expect(list.status).toBe(200);
    expect(list.body.data[0]).toMatchObject({ spentAmount: '0.0000', progressPercentage: 0 });
    const get = await request(api).get(`/api/v1/budgets/${budgetId}`);
    expect(get.status).toBe(200);
    expect(get.body.data.id).toBe(budgetId);
  });
  it('creates and updates a plan without trusting currency or ownership from the request', async () => {
    const repository = budgetRepositoryMock();
    repository.findCategory.mockResolvedValue(budgetCategory());
    repository.findById.mockResolvedValue(budgetRecord());
    const api = app(repository);
    const created = await request(api)
      .post('/api/v1/budgets')
      .send({ categoryId: budgetCategoryId, month: '2026-09', amount: '8000' });
    expect(created.status).toBe(201);
    expect(created.body.data).not.toHaveProperty('userId');
    const updated = await request(api)
      .patch(`/api/v1/budgets/${budgetId}`)
      .send({ amount: '9000' });
    expect(updated.status).toBe(200);
    expect(repository.updateAmount).toHaveBeenCalledWith(budgetOwner.id, budgetId, '9000.0000');
  });
  it('returns 409 for the same category and month', async () => {
    const repository = budgetRepositoryMock();
    repository.findCategory.mockResolvedValue(budgetCategory());
    repository.create.mockRejectedValue({ code: 'P2002' });
    const response = await request(app(repository))
      .post('/api/v1/budgets')
      .send({ categoryId: budgetCategoryId, month: '2026-09', amount: '8000' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('DUPLICATE_BUDGET');
  });
  it.each(['2026-13', '0000-01', '2026-9', '2026-09-01'])(
    'rejects invalid month %s before data access',
    async (month) => {
      const repository = budgetRepositoryMock();
      const response = await request(app(repository)).get(`/api/v1/budgets?month=${month}`);
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(repository.findMonth).not.toHaveBeenCalled();
    },
  );
  it.each(['0', '-1', '0.00001', '1000000000000000', 'NaN'])(
    'rejects invalid budget amount %s',
    async (amount) => {
      const repository = budgetRepositoryMock();
      const response = await request(app(repository))
        .post('/api/v1/budgets')
        .send({ categoryId: budgetCategoryId, month: '2026-09', amount });
      expect(response.status).toBe(422);
      expect(repository.create).not.toHaveBeenCalled();
    },
  );
  it.each([{ userId: 'spoofed' }, { currencyCode: 'USD' }])(
    'rejects extra ownership/currency fields',
    async (extra) => {
      const repository = budgetRepositoryMock();
      const response = await request(app(repository))
        .post('/api/v1/budgets')
        .send({ categoryId: budgetCategoryId, month: '2026-09', amount: '8000', ...extra });
      expect(response.status).toBe(422);
      expect(repository.create).not.toHaveBeenCalled();
    },
  );
  it.each([
    {},
    { amount: '100', categoryId: budgetCategoryId },
    { amount: '100', month: '2026-10' },
  ])('rejects empty or immutable-field updates', async (payload) => {
    const repository = budgetRepositoryMock();
    const response = await request(app(repository))
      .patch(`/api/v1/budgets/${budgetId}`)
      .send(payload);
    expect(response.status).toBe(422);
    expect(repository.updateAmount).not.toHaveBeenCalled();
  });
  it('rejects invalid IDs before data access', async () => {
    const repository = budgetRepositoryMock();
    const response = await request(app(repository)).get('/api/v1/budgets/not-a-uuid');
    expect(response.status).toBe(422);
    expect(repository.findById).not.toHaveBeenCalled();
  });
  it('does not reveal or delete another user plan', async () => {
    const repository = budgetRepositoryMock();
    const stranger = '44444444-4444-4444-8444-444444444444';
    const api = app(repository, true, stranger);
    const get = await request(api).get(`/api/v1/budgets/${budgetId}`);
    const update = await request(api).patch(`/api/v1/budgets/${budgetId}`).send({ amount: '1' });
    const remove = await request(api).delete(`/api/v1/budgets/${budgetId}`);
    expect([get.status, update.status, remove.status]).toEqual([404, 404, 404]);
    expect(repository.findById).toHaveBeenCalledWith(stranger, budgetId);
    expect(repository.delete).toHaveBeenCalledWith(stranger, budgetId);
    expect(repository.updateAmount).not.toHaveBeenCalled();
  });
  it('returns the deleted ID in the standard response', async () => {
    const repository = budgetRepositoryMock();
    repository.delete.mockResolvedValue(true);
    const response = await request(app(repository)).delete(`/api/v1/budgets/${budgetId}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ id: budgetId });
  });
});
