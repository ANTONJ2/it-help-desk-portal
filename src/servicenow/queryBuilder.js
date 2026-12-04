const SORT_FIELDS = {
  created: 'sys_created_on',
  number: 'number',
  title: 'short_description',
  status: 'state',
  urgency: 'urgency',
};

export const SORT_OPTIONS = Object.keys(SORT_FIELDS);

export const isSysId = (value) => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);

/**
 * ServiceNow uses ^ to separate conditions and runs values that start with
 * "javascript:", so text containing either could change the query.
 */
export const isSafeValue = (value) => !/\^|[\r\n]|javascript:/i.test(String(value));

export function condition(field, operator, value) {
  if (!isSafeValue(value)) throw new TypeError(`Unsafe value for ${field}`);
  return `${field}${operator}${value}`;
}

/** Every incident query starts here, so it always belongs to one employee. */
export function ownedBy(callerId, ...conditions) {
  if (!isSysId(callerId)) throw new TypeError('A valid ServiceNow user is required');
  return [condition('caller_id', '=', callerId), ...conditions].join('^');
}

export function incidentListQuery(callerId, { search, state, sort = 'created', direction = 'desc' } = {}) {
  const conditions = [];
  if (state) conditions.push(condition('state', '=', state));
  if (search) {
    // OR applies only to the condition just before it.
    conditions.push(condition('number', 'LIKE', search), `OR${condition('short_description', 'LIKE', search)}`);
  }

  const order = direction === 'asc' ? 'ORDERBY' : 'ORDERBYDESC';
  conditions.push(`${order}${SORT_FIELDS[sort] ?? SORT_FIELDS.created}`);
  // Keeps the order stable between pages when values are equal.
  if (sort !== 'number') conditions.push('ORDERBYDESCnumber');

  return ownedBy(callerId, ...conditions);
}
