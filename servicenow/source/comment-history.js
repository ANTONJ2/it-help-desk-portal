/*
 * Scripted REST resource: returns the public comments on one incident.
 * GET /callers/{caller_id}/incidents/{incident_id}/comments
 */
(function process(request, response) {
  // GlideRecord ignores access rules, so this script must check access itself.
  if (!gs.hasRole('helpdesk_portal_integration')) {
    response.setStatus(403);
    return;
  }

  var callerId = String(request.pathParams.caller_id);
  var incidentId = String(request.pathParams.incident_id);
  var sysId = /^[0-9a-f]{32}$/;

  var incident = new GlideRecord('incident');
  if (!sysId.test(callerId) || !sysId.test(incidentId) || !incident.get(incidentId) ||
      incident.getValue('caller_id') != callerId) {
    response.setStatus(404);
    return;
  }

  function fullName(userName) {
    var user = new GlideRecord('sys_user');
    return user.get('user_name', userName) ? user.getDisplayValue('name') : 'IT support';
  }

  var comments = [];
  var entry = new GlideRecord('sys_journal_field');
  entry.addQuery('element_id', incidentId);
  entry.addQuery('element', 'comments'); // Work notes use "work_notes" and are never selected.
  entry.orderByDesc('sys_created_on');
  entry.setLimit(200);
  entry.query();
  while (entry.next()) {
    var userName = entry.getValue('sys_created_by');
    comments.push({
      text: entry.getValue('value'),
      created: entry.getValue('sys_created_on'),
      author: fullName(userName),
      from_portal: userName == gs.getUserName()
    });
  }
  response.setBody({ comments: comments });
})(request, response);
