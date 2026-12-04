import { matchedData, validationResult } from 'express-validator';
import { SESSION_COOKIE } from '../config/session.js';
import { destroySession, regenerateSession, saveSession } from '../utils/sessions.js';

export function createAuthController({ authService, logger }) {
  return {
    showSignIn(req, res) {
      if (req.employee) return res.redirect(303, '/dashboard');
      const notice = req.query.signedOut === '1' ? 'You have signed out.' : null;
      res.render('login', { title: 'Sign in', notice });
    },

    async signIn(req, res) {
      const { email, password } = matchedData(req);
      const employeeId = validationResult(req).isEmpty()
        ? await authService.signIn(email, password)
        : null;

      if (!employeeId) {
        logger.warn({ requestId: req.id, ip: req.ip }, 'Sign-in failed');
        // One message for every cause, so it does not reveal which accounts exist.
        return res.status(401).render('login', {
          title: 'Sign in',
          error: 'The email or password is incorrect.',
          email,
        });
      }

      // A new session ID makes any ID known before sign-in useless.
      await regenerateSession(req);
      req.session.employeeId = employeeId;
      req.session.signedInAt = Date.now();
      await saveSession(req);

      logger.info({ requestId: req.id, employeeId }, 'Signed in');
      res.redirect(303, '/dashboard');
    },

    async signOut(req, res) {
      await destroySession(req);
      res.clearCookie(SESSION_COOKIE);
      res.redirect(303, '/login?signedOut=1');
    },
  };
}
