import { TOTAL_LIMIT_MS } from '../config/session.js';
import { regenerateSession } from '../utils/sessions.js';

/**
 * Loads the signed-in employee on every request, so deactivating an account
 * takes effect immediately.
 */
export function currentEmployee(employees) {
  return async (req, res, next) => {
    const { employeeId, signedInAt } = req.session;
    if (!employeeId) return next();

    const withinLimit = Date.now() - signedInAt < TOTAL_LIMIT_MS;
    const employee = withinLimit ? await employees.findById(employeeId) : null;

    if (employee?.isActive) {
      req.employee = employee;
      res.locals.employee = employee;
    } else {
      await regenerateSession(req);
    }
    next();
  };
}

/** Protects a route. Use it on every page that needs a signed-in employee. */
export function requireEmployee(req, res, next) {
  if (!req.employee) return res.redirect(303, '/login');
  // Stops the Back button from showing private pages after sign-out.
  res.set('Cache-Control', 'no-store');
  next();
}
