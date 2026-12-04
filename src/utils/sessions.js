import { promisify } from 'node:util';

// express-session uses callbacks. These versions work with async/await.
const run = (req, method) => promisify(req.session[method]).call(req.session);

/** Replaces the session with an empty one that has a new ID. */
export const regenerateSession = (req) => run(req, 'regenerate');
export const saveSession = (req) => run(req, 'save');
export const destroySession = (req) => run(req, 'destroy');
