import { setTimeout as delay } from 'node:timers/promises';
import { signComment } from '../servicenow/commentApi.js';
import { ServiceNowError } from '../servicenow/errors.js';
import { IN_PROGRESS, OPEN, RESOLVED } from '../servicenow/incidentValues.js';

export const PAGE_SIZE = 10;
const RECENT_COUNT = 5;
const DASHBOARD_LIMIT = 500;
const LOOKUP_ATTEMPTS = 5;

/** Ticket rules. The employee always comes from the session, never from a form. */
export function createTicketService({ incidents, comments, submissions, logger, wait = delay }) {
  /** Looks for a ticket that another request, or one that timed out, may have created. */
  async function findSubmitted(callerId, key) {
    try {
      for (let attempt = 1; attempt <= LOOKUP_ATTEMPTS; attempt += 1) {
        const incident = await incidents.findBySubmissionKey(callerId, key);
        if (incident) return incident;
        if (attempt < LOOKUP_ATTEMPTS) await wait(1000);
      }
    } catch (err) {
      if (!(err instanceof ServiceNowError)) throw err;
      logger.warn({ err }, 'Could not look up a submitted ticket');
    }
    return null;
  }

  return {
    /**
     * Creates a ticket once per submission key. Returns null when it is not
     * certain whether the ticket exists, and throws when it was not created.
     */
    async raise(employee, ticket, submissionKey) {
      const callerId = employee.servicenowSysId;

      if (await submissions.claim(submissionKey, employee.id)) {
        try {
          return await incidents.create(callerId, { ...ticket, submissionKey });
        } catch (err) {
          if (!err.mayHaveSaved) throw err;
          logger.warn({ err }, 'Ticket creation could not be confirmed');
        }
      }
      return findSubmitted(callerId, submissionKey);
    },

    /** The incident is null if it does not exist or belongs to someone else. */
    async findWithComments(employee, id) {
      const callerId = employee.servicenowSysId;
      const incident = await incidents.findById(callerId, id);
      if (!incident) return { incident: null, comments: null };

      // The ticket is still useful when only its comments cannot be loaded.
      const history = await comments.list(callerId, id).catch((err) => {
        if (!(err instanceof ServiceNowError)) throw err;
        logger.error({ err }, 'Could not load comments');
        return null;
      });
      return { incident, comments: history };
    },

    /** Returns "added", "repeated" (the same form was sent before) or "refused". */
    async addComment(employee, id, text, submissionKey) {
      if (!await submissions.claim(submissionKey, employee.id)) return 'repeated';
      const added = await incidents.addComment(employee.servicenowSysId, id, signComment(employee.name, text));
      return added ? 'added' : 'refused';
    },

    list(employee, { status, ...filters }) {
      return incidents.list(employee.servicenowSysId, { ...filters, state: status, pageSize: PAGE_SIZE });
    },

    /** Counts come from the newest 500 tickets, which is one request to ServiceNow. */
    async summary(employee) {
      const { incidents: all, total } = await incidents.list(employee.servicenowSysId, { pageSize: DASHBOARD_LIMIT });
      const count = (states) => all.filter((incident) => states.includes(incident.status.value)).length;
      return {
        total,
        open: count(OPEN),
        inProgress: count([IN_PROGRESS]),
        resolved: count(RESOLVED),
        recent: all.slice(0, RECENT_COUNT),
      };
    },
  };
}
