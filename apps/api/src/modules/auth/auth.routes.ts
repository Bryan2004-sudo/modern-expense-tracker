import { Router } from 'express';
import { AuthController } from './auth.controller';

export function createAuthRouter(): Router {
  const router = Router();
  const controller = new AuthController();

  router.get('/me', controller.me.bind(controller));
  return router;
}
