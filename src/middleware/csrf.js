import { csrfSync } from 'csrf-sync';

const { csrfSynchronisedProtection } = csrfSync({
  getTokenFromRequest: (req) => req.body?._csrf,
});

/** Rejects forms that were not created by this portal for this session. */
export const csrfProtection = [
  csrfSynchronisedProtection,
  (req, res, next) => {
    // A function, so a session is only created for pages that contain a form.
    res.locals.csrfToken = () => req.csrfToken();
    next();
  },
];
