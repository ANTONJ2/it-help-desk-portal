import { body } from 'express-validator';
import { CATEGORIES, STATUSES, URGENCIES } from '../servicenow/incidentValues.js';
import { SORT_OPTIONS } from '../servicenow/queryBuilder.js';

export const newTicketRules = [
  body('title').isString().bail().trim().isLength({ min: 5, max: 160 })
    .withMessage('Enter a title between 5 and 160 characters.'),
  body('description').isString().bail().trim().isLength({ min: 10, max: 4000 })
    .withMessage('Enter a description between 10 and 4,000 characters.'),
  body('category').isString().bail().isIn(Object.keys(CATEGORIES)).withMessage('Choose a category.'),
  body('urgency').isString().bail().isIn(Object.keys(URGENCIES)).withMessage('Choose an urgency.'),
  body('submissionKey').isString().bail().isUUID(),
];

export const commentRules = [
  body('comment').isString().bail().trim().isLength({ min: 1, max: 2000 }),
  body('submissionKey').isString().bail().isUUID(),
];

/** Reads the My Tickets filters from the address. Unknown values use the default. */
export function parseListFilters(query) {
  const text = (name) => (typeof query[name] === 'string' ? query[name].trim() : '');
  const choose = (name, allowed, fallback) => (allowed.includes(text(name)) ? text(name) : fallback);
  const page = Number(text('page'));

  return {
    search: text('search').slice(0, 100),
    status: choose('status', Object.keys(STATUSES), ''),
    sort: choose('sort', SORT_OPTIONS, 'created'),
    direction: choose('direction', ['asc', 'desc'], 'desc'),
    page: Number.isInteger(page) && page > 0 && page <= 1000 ? page : 1,
  };
}
