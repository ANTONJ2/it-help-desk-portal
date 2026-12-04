import { Router } from 'express';
import { requireEmployee } from '../middleware/currentEmployee.js';
import { commentRules, newTicketRules } from '../validators/ticketValidator.js';

export function ticketRoutes(controller) {
  const router = Router();
  router.get('/', (req, res) => res.redirect(303, '/dashboard'));
  router.get('/dashboard', requireEmployee, controller.dashboard);
  router.get('/tickets', requireEmployee, controller.list);
  router.get('/tickets/new', requireEmployee, controller.showForm);
  router.post('/tickets', requireEmployee, newTicketRules, controller.create);
  router.get('/tickets/:id', requireEmployee, controller.show);
  router.post('/tickets/:id/comments', requireEmployee, commentRules, controller.addComment);
  return router;
}
