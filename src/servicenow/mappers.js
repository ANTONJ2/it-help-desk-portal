// The only incident fields the portal ever requests. Work notes must not be added.
export const INCIDENT_FIELDS = [
  'sys_id', 'number', 'short_description', 'description', 'category', 'state',
  'urgency', 'assignment_group', 'caller_id', 'sys_created_on', 'sys_updated_on',
].join(',');

// ServiceNow sends each field as { value, display_value }.
const choice = (field) => ({ value: field?.value ?? '', label: field?.display_value ?? '' });

/** Raw ServiceNow dates are in UTC but do not say so. */
export const toDate = (value) => new Date(`${value.replace(' ', 'T')}Z`);

/** Converts a ServiceNow incident into the names used by the portal. */
export function toIncident(row) {
  return {
    id: row.sys_id.value,
    number: row.number.value,
    title: row.short_description?.value ?? '',
    description: row.description?.value ?? '',
    category: choice(row.category),
    status: choice(row.state),
    urgency: choice(row.urgency),
    assignmentGroup: row.assignment_group?.display_value ?? '',
    callerId: row.caller_id?.value ?? '',
    createdAt: toDate(row.sys_created_on.value),
    updatedAt: toDate(row.sys_updated_on.value),
  };
}
