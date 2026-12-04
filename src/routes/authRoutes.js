import { Router } from 'express';
import { requireEmployee } from '../middleware/currentEmployee.js';
import { signInLimits } from '../middleware/signInLimits.js';
import { signInRules } from '../validators/authValidator.js';

export function authRoutes(controller) {
  const router = Router();
  router.get('/login', controller.showSignIn);
  router.post('/login', signInLimits(), signInRules, controller.signIn);
  router.post('/logout', requireEmployee, controller.signOut);
  return router;
}
