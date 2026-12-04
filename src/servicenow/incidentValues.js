// Values confirmed in the ServiceNow instance during Phase 4.
export const CATEGORIES = { hardware: 'Hardware', software: 'Software', network: 'Network' };
export const URGENCIES = { 1: 'High', 2: 'Medium', 3: 'Low' };
export const STATUSES = { 1: 'New', 2: 'In Progress', 3: 'On Hold', 6: 'Resolved', 7: 'Closed', 8: 'Canceled' };

export const IN_PROGRESS = '2';
export const OPEN = ['1', '2', '3'];
export const RESOLVED = ['6', '7'];
// ServiceNow does not accept comments in these states.
export const CLOSED = ['7', '8'];
