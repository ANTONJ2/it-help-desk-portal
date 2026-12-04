import { randomUUID } from 'node:crypto';
import { matchedData, validationResult } from 'express-validator';
import { ServiceNowError } from '../servicenow/errors.js';
import { CATEGORIES, CLOSED, STATUSES, URGENCIES } from '../servicenow/incidentValues.js';
import { isSafeValue } from '../servicenow/queryBuilder.js';
import { PAGE_SIZE } from '../services/ticketService.js';
import { saveSession } from '../utils/sessions.js';
import { parseListFilters } from '../validators/ticketValidator.js';

const NOT_CREATED = 'Your ticket was not created because the ticketing system had a problem. Please try again.';
const NOT_CONFIRMED = 'We could not confirm whether your ticket was created. Check My tickets before you try again.';
const COMMENT_INVALID = 'Enter a comment of up to 2,000 characters.';
const COMMENT_FAILED = 'Your comment was not added because the ticketing system had a problem. Please try again.';
const COMMENT_NOT_CONFIRMED = 'We could not confirm whether your comment was added. Check the comments before you try again.';
const COMMENT_REFUSED = 'Comments can no longer be added to this ticket.';
const COMMENT_REPEATED = 'This comment was already sent. Refresh the page if you do not see it.';

/** A message that is shown once, on the next page. */
function takeNotice(req) {
  const { notice } = req.session;
  delete req.session.notice;
  return notice;
}

/** Builds a My Tickets address that keeps the current filters. */
function listUrl(filters, changes = {}) {
  const params = Object.entries({ ...filters, ...changes }).filter(([, value]) => value !== '');
  return `/tickets?${new URLSearchParams(params)}`;
}

export function createTicketController({ tickets, logger }) {
  // Lets a page still open, with a message, when ServiceNow is not working.
  const nullIfUnavailable = (req) => (err) => {
    if (!(err instanceof ServiceNowError)) throw err;
    logger.error({ err, requestId: req.id }, 'ServiceNow is unavailable');
    return null;
  };

  function renderForm(res, { status = 200, values = {}, errors = {}, error = null, submissionKey = randomUUID() }) {
    res.status(status).render('tickets/new', {
      title: 'Raise a ticket', values, errors, error, submissionKey, categories: CATEGORIES, urgencies: URGENCIES,
    });
  }

  async function renderTicket(req, res, next, { status = 200, error = null, text = '' } = {}) {
    const found = await tickets.findWithComments(req.employee, req.params.id).catch(nullIfUnavailable(req));
    if (found && !found.incident) return next(); // Shows "Page not found".

    res.status(found ? status : 503).render('tickets/detail', {
      title: found ? found.incident.number : 'Ticket',
      notice: takeNotice(req),
      found,
      canComment: found && !CLOSED.includes(found.incident.status.value),
      error,
      text,
      submissionKey: randomUUID(),
    });
  }

  return {
    async dashboard(req, res) {
      const summary = await tickets.summary(req.employee).catch(nullIfUnavailable(req));
      res.status(summary ? 200 : 503).render('dashboard', { title: 'Dashboard', summary });
    },

    async list(req, res) {
      const filters = parseListFilters(req.query);
      const searchIsSafe = isSafeValue(filters.search);
      const found = searchIsSafe
        ? await tickets.list(req.employee, filters).catch(nullIfUnavailable(req))
        : { incidents: [], total: 0 };

      const lastPage = Math.max(1, Math.ceil((found?.total ?? 0) / PAGE_SIZE));
      if (found && filters.page > lastPage) return res.redirect(303, listUrl(filters, { page: lastPage }));

      let status = 200;
      if (!found) status = 503;
      else if (!searchIsSafe) status = 400;

      res.status(status).render('tickets/list', {
        title: 'My tickets',
        notice: takeNotice(req),
        filters,
        found,
        searchIsSafe,
        lastPage,
        statuses: STATUSES,
        listUrl: (changes) => listUrl(filters, changes),
      });
    },

    showForm(req, res) {
      renderForm(res, {});
    },

    async create(req, res) {
      const errors = validationResult(req).mapped();
      const { submissionKey, ...values } = matchedData(req, { onlyValidData: false });
      if (Object.keys(errors).length > 0) {
        return renderForm(res, {
          status: 422, values, errors, submissionKey: errors.submissionKey ? undefined : submissionKey,
        });
      }

      let incident;
      try {
        incident = await tickets.raise(req.employee, values, submissionKey);
      } catch (err) {
        nullIfUnavailable(req)(err);
        return renderForm(res, { status: 503, values, error: NOT_CREATED });
      }
      if (!incident) return renderForm(res, { status: 503, values, error: NOT_CONFIRMED });

      req.session.notice = `Ticket ${incident.number} has been created.`;
      await saveSession(req);
      // Redirecting means that refreshing the page cannot submit the form again.
      res.redirect(303, `/tickets/${incident.id}`);
    },

    show: (req, res, next) => renderTicket(req, res, next),

    async addComment(req, res, next) {
      const { comment, submissionKey } = matchedData(req, { onlyValidData: false });
      const fail = (status, error) => renderTicket(req, res, next, { status, error, text: comment });
      if (!validationResult(req).isEmpty()) return fail(422, COMMENT_INVALID);

      let outcome;
      try {
        outcome = await tickets.addComment(req.employee, req.params.id, comment, submissionKey);
      } catch (err) {
        nullIfUnavailable(req)(err);
        return fail(503, err.mayHaveSaved ? COMMENT_NOT_CONFIRMED : COMMENT_FAILED);
      }
      if (outcome === 'refused') return fail(409, COMMENT_REFUSED);

      req.session.notice = outcome === 'added' ? 'Your comment has been added.' : COMMENT_REPEATED;
      await saveSession(req);
      res.redirect(303, `/tickets/${req.params.id}`);
    },
  };
}
