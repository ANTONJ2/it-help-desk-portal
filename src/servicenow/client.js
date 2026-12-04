import { setTimeout as delay } from 'node:timers/promises';
import { codeForStatus, ServiceNowError } from './errors.js';

const RETRYABLE = ['unreachable', 'unavailable'];

/** Sends requests to ServiceNow. This is the only file that knows the password. */
export function createServiceNowClient({
  baseUrl, username, password, logger, timeoutMs = 15_000, retryDelayMs = 500,
}) {
  const authorization = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;

  async function send(method, path, { query = {}, body } = {}) {
    const startedAt = performance.now();
    let response;
    let text;

    try {
      response = await fetch(`${baseUrl}${path}?${new URLSearchParams(query)}`, {
        method,
        headers: { authorization, accept: 'application/json', 'content-type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error', // Never send the password to another address.
      });
      text = await response.text();
    } catch (err) {
      if (err.name === 'TimeoutError') {
        throw new ServiceNowError('timeout', `ServiceNow did not answer within ${timeoutMs} ms`, method);
      }
      throw new ServiceNowError('unreachable', `Could not reach ServiceNow (${err.cause?.code ?? err.name})`, method);
    } finally {
      // The query and body are left out because they contain employees' text.
      logger.info({
        method, path, status: response?.status, durationMs: Math.round(performance.now() - startedAt),
      }, 'ServiceNow request');
    }

    if (!response.ok) {
      throw new ServiceNowError(codeForStatus(response.status), `ServiceNow returned status ${response.status}`, method);
    }

    const result = parseResult(text);
    if (result === undefined) {
      // For example, a sleeping instance answers with a web page.
      throw new ServiceNowError('invalid_response', 'ServiceNow did not return the expected JSON', method);
    }
    return { result, total: Number(response.headers.get('x-total-count') ?? 0) };
  }

  return {
    /** Reads are retried once. Changes never are, because that could create duplicates. */
    async request(method, path, options) {
      try {
        return await send(method, path, options);
      } catch (err) {
        if (method !== 'GET' || !RETRYABLE.includes(err.code)) throw err;
        await delay(retryDelayMs);
        return send(method, path, options);
      }
    },
  };
}

function parseResult(text) {
  try {
    return JSON.parse(text)?.result;
  } catch {
    return undefined;
  }
}
