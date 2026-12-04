import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

const LABELS = { state: { 1: 'New', 2: 'In Progress', 3: 'On Hold', 6: 'Resolved', 7: 'Closed' } };
const newSysId = () => randomBytes(16).toString('hex');

// Understands the small part of ServiceNow's query language that the portal uses.
function matches(row, text) {
  const [, field, operator, value] = text.match(/^([a-z_]+)(=|LIKE)(.*)$/);
  const actual = String(row[field] ?? '');
  return operator === '=' ? actual === value : actual.toLowerCase().includes(value.toLowerCase());
}

function runQuery(rows, query) {
  const groups = [];
  const orders = [];
  for (const part of (query ?? '').split('^').filter(Boolean)) {
    if (part.startsWith('ORDERBY')) orders.push(part);
    else if (part.startsWith('OR')) groups.at(-1).push(part.slice(2));
    else groups.push([part]);
  }
  const found = rows.filter((row) => groups.every((group) => group.some((text) => matches(row, text))));
  for (const order of orders.reverse()) {
    const [, descending, field] = order.match(/^ORDERBY(DESC)?(.+)$/);
    found.sort((a, b) => String(a[field]).localeCompare(String(b[field])) * (descending ? -1 : 1));
  }
  return found;
}

function format(row, params) {
  const fields = params.get('sysparm_fields')?.split(',') ?? Object.keys(row);
  const all = params.get('sysparm_display_value') === 'all';
  return Object.fromEntries(fields.map((field) => {
    const value = String(row[field] ?? '');
    return [field, all ? { value, display_value: LABELS[field]?.[value] ?? value } : value];
  }));
}

/** An in-memory ServiceNow for repeatable tests. */
export async function startFakeServiceNow() {
  const incidents = [];
  const users = [];
  const requests = [];
  const planned = [];

  function addIncident(values) {
    const incident = {
      sys_id: newSysId(),
      number: `INC${String(incidents.length + 1).padStart(7, '0')}`,
      state: '1',
      category: 'hardware',
      urgency: '3',
      sys_created_on: '2026-12-05 09:30:00',
      sys_updated_on: '2026-12-05 09:30:00',
      journal: [],
      ...values,
    };
    incidents.push(incident);
    return incident;
  }

  function respond(method, url, body) {
    const history = url.pathname.match(/^\/api\/1\/helpdesk_portal\/callers\/(\w+)\/incidents\/(\w+)\/comments$/);
    if (history) {
      const incident = incidents.find((row) => row.caller_id === history[1] && row.sys_id === history[2]);
      return incident ? [200, { comments: incident.journal }] : [404];
    }
    const [table, id] = url.pathname.replace('/api/now/table/', '').split('/');
    if (method === 'POST') return [201, format(addIncident(body), url.searchParams)];
    if (method === 'PATCH') {
      const incident = incidents.find((row) => row.sys_id === id);
      if (!incident) return [404];
      if (body.comments) {
        incident.journal.unshift({
          text: body.comments, created: '2026-12-05 10:00:00', author: 'Help Desk Portal', from_portal: true,
        });
      }
      return [200, format(Object.assign(incident, body), url.searchParams)];
    }
    const found = runQuery(table === 'sys_user' ? users : incidents, url.searchParams.get('sysparm_query'));
    const start = Number(url.searchParams.get('sysparm_offset') ?? 0);
    const page = found.slice(start, start + Number(url.searchParams.get('sysparm_limit') ?? 10));
    return [200, page.map((row) => format(row, url.searchParams)), found.length];
  }

  const server = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    const url = new URL(req.url, 'http://localhost');
    const body = text ? JSON.parse(text) : undefined;
    requests.push({ method: req.method, path: url.pathname, query: url.searchParams.get('sysparm_query'), body });

    const next = planned.shift();
    const plan = next?.pass ? undefined : next;
    if (plan?.saveFirst) respond(req.method, url, body);
    if (plan?.hang) return;
    if (plan) return res.writeHead(plan.status ?? 200).end(plan.body ?? '{"error":{}}');

    const [status, result, total] = respond(req.method, url, body);
    res.writeHead(status, { 'content-type': 'application/json', 'x-total-count': total ?? 0 });
    res.end(JSON.stringify(status < 400 ? { result } : { error: {} }));
  });
  await new Promise((resolve) => { server.listen(0, 'localhost', resolve); });

  return {
    url: `http://localhost:${server.address().port}`,
    incidents,
    users,
    requests,
    addIncident,
    /** Replaces the next answer: { status, body }, { hang: true } (optionally with saveFirst), or { pass: true } to answer normally. */
    planResponse: (plan) => planned.push(plan),
    reset() {
      for (const list of [incidents, users, requests, planned]) list.length = 0;
    },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => { server.close(resolve); });
    },
  };
}
