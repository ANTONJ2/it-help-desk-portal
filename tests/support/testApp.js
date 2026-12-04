import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/utils/logger.js';

const noIncidents = { list: async () => ({ incidents: [], total: 0 }) };

const noComments = { list: async () => [] };

export function buildApp(db, incidents = noIncidents, comments = noComments) {
  return createApp({
    config: { isProduction: false, sessionSecret: 'x'.repeat(32), trustProxyHops: 0 },
    db,
    logger: createLogger('silent'),
    incidents,
    comments,
  });
}

/** Reads a hidden field, such as the CSRF token, from a page. */
export const hiddenField = (html, name) => html.match(new RegExp(`name="${name}" value="([^"]+)"`))[1];
export const tokenFrom = (html) => hiddenField(html, '_csrf');
