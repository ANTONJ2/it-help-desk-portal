// After these failures, ServiceNow may or may not have saved a change.
const UNCERTAIN = ['timeout', 'unreachable', 'unavailable', 'invalid_response'];

/**
 * One error type for every ServiceNow failure.
 * Codes: authentication, permission, not_found, rate_limited, rejected, timeout,
 * unreachable, unavailable, invalid_response.
 */
export class ServiceNowError extends Error {
  constructor(code, message, method = 'GET') {
    super(message);
    this.name = 'ServiceNowError';
    this.code = code;
    this.status = 503; // What the employee's browser receives.
    this.mayHaveSaved = method !== 'GET' && UNCERTAIN.includes(code);
  }
}

export function codeForStatus(status) {
  if (status >= 500) return 'unavailable';
  return { 401: 'authentication', 403: 'permission', 404: 'not_found', 429: 'rate_limited' }[status] ?? 'rejected';
}
