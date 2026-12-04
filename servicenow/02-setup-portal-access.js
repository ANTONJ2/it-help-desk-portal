/*
 * Creates the portal's restricted role, integration user, access rules, groups and
 * two test employees. Safe to run again: existing records are kept.
 *
 * Run it in ServiceNow with the security_admin role elevated:
 * All > System Definition > Scripts - Background, scope "global".
 */
(function setUpPortalAccess() {
  var ROLE = 'helpdesk_portal_integration';
  var INTEGRATION_USER = 'helpdesk.portal';
  var NOT_CLOSED = 'incident_stateNOT IN7,8^EQ';
  var output = [];

  function print(text) {
    output.push(text);
  }

  function insertRecord(table, values) {
    var row = new GlideRecord(table);
    row.initialize();
    for (var field in values) row.setValue(field, values[field]);
    var id = row.insert();
    if (!id) throw 'Could not create a record in ' + table + '. Is security_admin elevated?';
    return String(id);
  }

  // Finds a record by one field, or creates it. Returns its sys_id.
  function ensureRecord(table, field, value, otherValues) {
    var row = new GlideRecord(table);
    row.addQuery(field, value);
    row.query();
    if (row.next()) {
      print('Kept     ' + table + ': ' + value);
      return row.getUniqueValue();
    }
    otherValues[field] = value;
    var id = insertRecord(table, otherValues);
    print('Created  ' + table + ': ' + value);
    return id;
  }

  // Copies the internal type and operation values from a built-in incident rule.
  function findBuiltInAcl(operation) {
    var acl = new GlideRecord('sys_security_acl');
    acl.addQuery('name', 'incident');
    acl.addQuery('active', true);
    acl.query();
    while (acl.next()) {
      if (acl.getDisplayValue('type') == 'record' && acl.getDisplayValue('operation') == operation) return acl;
    }
    throw 'No built-in incident access rule found for: ' + operation;
  }

  function roleHasAcl(roleId, name, operation) {
    var link = new GlideRecord('sys_security_acl_role');
    link.addQuery('sys_user_role', roleId);
    link.query();
    while (link.next()) {
      var acl = new GlideRecord('sys_security_acl');
      if (acl.get(link.getValue('sys_security_acl')) &&
          acl.getValue('name') == name && acl.getDisplayValue('operation') == operation) return true;
    }
    return false;
  }

  function ensureAcl(roleId, name, operation, condition, script) {
    var label = operation + ' on ' + name;
    if (roleHasAcl(roleId, name, operation)) {
      print('Kept     access rule: ' + label);
      return;
    }
    var builtIn = findBuiltInAcl(operation);
    // Created inactive, so it never applies to everyone before its role is attached.
    var aclId = insertRecord('sys_security_acl', {
      name: name,
      type: builtIn.getValue('type'),
      operation: builtIn.getValue('operation'),
      condition: condition,
      advanced: !!script,
      script: script || '',
      description: 'IT Help Desk Portal integration',
      active: false
    });
    insertRecord('sys_security_acl_role', { sys_security_acl: aclId, sys_user_role: roleId });

    var acl = new GlideRecord('sys_security_acl');
    acl.get(aclId);
    acl.setValue('active', true);
    acl.update();
    print('Created  access rule: ' + label);
  }

  // Prints the existing rules for one field and returns how many there are.
  function reportFieldRules(name, operation) {
    var count = 0;
    var acl = new GlideRecord('sys_security_acl');
    acl.addQuery('name', name);
    acl.addQuery('active', true);
    acl.query();
    while (acl.next()) {
      if (acl.getDisplayValue('type') != 'record' || acl.getDisplayValue('operation') != operation) continue;
      count++;
      var roles = [];
      var link = new GlideRecord('sys_security_acl_role');
      link.addQuery('sys_security_acl', acl.getUniqueValue());
      link.query();
      while (link.next()) roles.push(link.getDisplayValue('sys_user_role'));
      print('Existing ' + operation + ' rule on ' + name + ': ' + (roles.join(', ') || 'no role') +
        ' | ' + acl.getDisplayValue('decision_type') + ' | ' + (acl.getValue('condition') || ''));
    }
    return count;
  }

  // Lets the role fill in a field while creating a ticket, but not change it later.
  // A rule is only added next to existing ones. Adding the first rule for a field
  // would replace the general rule and could block other people.
  function allowFieldOnNewTickets(roleId, field) {
    var whileCreating = 'answer = current.isNewRecord() || current.getValue("opened_by") == gs.getUserID();';
    var operations = ['create', 'write'];
    var tables = ['incident', 'task'];
    var added = false;
    for (var i = 0; i < operations.length; i++) {
      for (var j = 0; j < tables.length; j++) {
        var name = tables[j] + '.' + field;
        if (reportFieldRules(name, operations[i]) > 0) {
          ensureAcl(roleId, name, operations[i], '', whileCreating);
          added = true;
          break;
        }
      }
    }
    if (!added) print('CHECK    no access rules found for the field ' + field);
  }

  function ensureUserHasRole(userId, roleId) {
    var link = new GlideRecord('sys_user_has_role');
    link.addQuery('user', userId);
    link.addQuery('role', roleId);
    link.query();
    if (!link.next()) insertRecord('sys_user_has_role', { user: userId, role: roleId });
  }

  function ensureEmployee(userName, firstName, lastName) {
    var id = ensureRecord('sys_user', 'user_name', userName, {
      first_name: firstName,
      last_name: lastName,
      email: userName + '@example.com',
      active: true
    });
    print('         sys_id for ' + firstName + ' ' + lastName + ': ' + id);
  }

  try {
    var roleId = ensureRecord('sys_user_role', 'name', ROLE, {
      description: 'Lets the IT Help Desk Portal read incidents and add comments'
    });

    ensureAcl(roleId, 'incident', 'read', '');
    ensureAcl(roleId, 'incident', 'conditional_table_query_range', '');
    ensureAcl(roleId, 'incident', 'write', NOT_CLOSED);
    ensureAcl(roleId, 'incident.comments', 'write', NOT_CLOSED);
    allowFieldOnNewTickets(roleId, 'description');
    allowFieldOnNewTickets(roleId, 'urgency');

    // No password is set here. An admin sets it on the user record.
    var userId = ensureRecord('sys_user', 'user_name', INTEGRATION_USER, {
      first_name: 'Help Desk',
      last_name: 'Portal',
      web_service_access_only: true,
      active: true
    });
    ensureUserHasRole(userId, roleId);

    // ServiceNow lets people edit incidents they opened. Recording the employee as
    // the opener stops the integration user from gaining that access.
    ensureRecord('sys_script', 'name', 'Help Desk Portal: set opened by', {
      collection: 'incident',
      when: 'before',
      order: 50,
      action_insert: true,
      advanced: true,
      active: true,
      condition: 'gs.getUserName() == "' + INTEGRATION_USER + '" && !current.caller_id.nil()',
      script: '(function executeRule(current) {\n  current.setValue("opened_by", current.getValue("caller_id"));\n})(current);'
    });

    ensureRecord('sys_user_group', 'name', 'Hardware', { active: true });
    ensureRecord('sys_user_group', 'name', 'Software', { active: true });
    ensureRecord('sys_user_group', 'name', 'Network', { active: true });

    ensureEmployee('asha.rao', 'Asha', 'Rao');
    ensureEmployee('ben.carter', 'Ben', 'Carter');
    print('\nSetup finished.');
  } catch (err) {
    print('\nSTOPPED: ' + err);
  }

  gs.print('\n' + output.join('\n'));
})();
