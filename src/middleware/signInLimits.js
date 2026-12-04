import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

const WINDOW_MINUTES = 15;

/**
 * Limits failed sign-ins per address, and more tightly per address and email.
 * Counting by email alone would let an attacker lock someone else out.
 */
export function signInLimits() {
  const shared = {
    windowMs: WINDOW_MINUTES * 60 * 1000,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).render('login', {
      title: 'Sign in',
      error: `Too many attempts. Please wait ${WINDOW_MINUTES} minutes and try again.`,
    }),
  };

  return [
    rateLimit({ ...shared, limit: 20 }),
    rateLimit({
      ...shared,
      limit: 5,
      keyGenerator: (req) => {
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        return `${ipKeyGenerator(req.ip)}|${email}`;
      },
    }),
  ];
}
