import { URGENCIES } from '../servicenow/incidentValues.js';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const STATUS_STYLES = { 1: 'new', 2: 'progress', 3: 'hold', 6: 'resolved', 7: 'closed', 8: 'closed' };

/** Functions that every page template can use. */
export const viewHelpers = {
  /** Uses the time zone of the computer running the portal. */
  formatDate: (date) => dateFormat.format(date),
  // ServiceNow labels look like "3 - Low", so the portal uses its own.
  urgencyLabel: (urgency) => URGENCIES[urgency.value] ?? urgency.label,
  statusStyle: (status) => STATUS_STYLES[status.value] ?? 'unknown',
};
