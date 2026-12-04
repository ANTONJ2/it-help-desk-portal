import { ServiceNowError } from './errors.js';
import { toDate } from './mappers.js';

const SIGNATURE = /^\[Portal\] (.+)\r?\n/;

/**
 * ServiceNow records the shared integration user as the author of portal comments,
 * so the employee's name goes on the first line.
 */
export function signComment(name, text) {
  // ServiceNow shows text between [code] tags as HTML. Breaking the tag keeps it as text.
  const plainText = text.replace(/\[(\/?)code\]/gi, '[$1 code]');
  return `[Portal] ${name}\n${plainText}`;
}

/** Support staff may use [code] with HTML. The portal shows only its text. */
const withoutHtml = (text) => text.replace(
  /\[code\]([\s\S]*?)\[\/code\]/gi, (match, html) => html.replace(/<[^>]*>/g, ''));

function toComment({ text, created, author, from_portal: fromPortal }) {
  // Only the integration user's comments can carry a trusted signature.
  const signature = fromPortal ? text.match(SIGNATURE) : null;
  return {
    author: signature?.[1] ?? author,
    isEmployee: Boolean(signature),
    text: withoutHtml(signature ? text.slice(signature[0].length) : text),
    createdAt: toDate(created),
  };
}

/** Reads public comments through the portal's own endpoint in ServiceNow. */
export function createCommentApi(client, path) {
  return {
    /** Returns the newest 200 comments, oldest first. */
    async list(callerId, incidentId) {
      if (!path) throw new ServiceNowError('rejected', 'SERVICENOW_COMMENTS_PATH is not set in .env');
      const { result } = await client.request('GET', `${path}/callers/${callerId}/incidents/${incidentId}/comments`);
      return result.comments.map(toComment).reverse();
    },
  };
}
