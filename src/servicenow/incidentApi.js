import { ServiceNowError } from './errors.js';
import { CLOSED } from './incidentValues.js';
import { INCIDENT_FIELDS, toIncident } from './mappers.js';
import { condition, incidentListQuery, isSysId, ownedBy } from './queryBuilder.js';

const PATH = '/api/now/table/incident';
const FORMAT = {
  sysparm_fields: INCIDENT_FIELDS,
  sysparm_display_value: 'all',
  sysparm_exclude_reference_link: 'true',
};

/**
 * Incident operations. Each one needs the employee's ServiceNow ID, because the
 * integration user can see everyone's incidents and ServiceNow cannot check for us.
 */
export function createIncidentApi(client) {
  // ServiceNow can ignore an invalid filter and return other people's incidents.
  function toOwnIncident(row, callerId, method) {
    const incident = toIncident(row);
    if (incident.callerId !== callerId) {
      throw new ServiceNowError('invalid_response', 'ServiceNow returned an incident for another employee', method);
    }
    return incident;
  }

  async function search(callerId, sysparm_query, limit, offset = 0) {
    const { result, total } = await client.request('GET', PATH, {
      query: { ...FORMAT, sysparm_query, sysparm_limit: limit, sysparm_offset: offset },
    });
    return { incidents: result.map((row) => toOwnIncident(row, callerId, 'GET')), total };
  }

  async function findOne(callerId, filter) {
    const { incidents } = await search(callerId, ownedBy(callerId, filter), 1);
    return incidents[0] ?? null;
  }

  return {
    /** Returns one page of incidents and the total number that match. */
    list(callerId, { page = 1, pageSize = 10, ...filters } = {}) {
      return search(callerId, incidentListQuery(callerId, filters), pageSize, (page - 1) * pageSize);
    },

    /** Returns null when the incident does not exist or belongs to someone else. */
    async findById(callerId, id) {
      if (!isSysId(id)) return null;
      const incident = await findOne(callerId, condition('sys_id', '=', id));
      return incident?.id === id ? incident : null;
    },

    /** Finds the incident created by one form submission, for use after a timeout. */
    findBySubmissionKey: (callerId, key) => findOne(callerId, condition('correlation_id', '=', key)),

    /** Only the fields listed here can be set. */
    async create(callerId, { title, description, category, urgency, submissionKey }) {
      if (!isSysId(callerId)) throw new TypeError('A valid ServiceNow user is required');
      const { result } = await client.request('POST', PATH, {
        query: FORMAT,
        body: {
          short_description: title,
          description,
          category,
          urgency,
          caller_id: callerId,
          correlation_id: submissionKey,
        },
      });
      return toOwnIncident(result, callerId, 'POST');
    },

    /** Returns false, and changes nothing, if the incident is closed or belongs to someone else. */
    async addComment(callerId, id, text) {
      const incident = await this.findById(callerId, id);
      if (!incident || CLOSED.includes(incident.status.value)) return false;
      await client.request('PATCH', `${PATH}/${id}`, { query: { sysparm_fields: 'sys_id' }, body: { comments: text } });
      return true;
    },
  };
}
