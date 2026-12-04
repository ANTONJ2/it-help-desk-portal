/*
 * READ-ONLY. Reports the settings the portal depends on. Changes nothing.
 * Run it in ServiceNow: All > System Definition > Scripts - Background, scope "global".
 */
(function inspectInstance() {
  var output = [];

  function print(text) {
    output.push(text);
  }

  // Runs one part of the report. A failure there does not stop the rest.
  function section(title, run) {
    print('\n## ' + title);
    try {
      run();
    } catch (err) {
      print('Could not read this: ' + err);
    }
  }

  // Calls handle for each matching row. Filters look like ['field', 'operator', 'value'].
  // Unknown fields stop the query, because ServiceNow could otherwise return every row.
  function eachRow(table, filters, orderBy, handle) {
    var row = new GlideRecord(table);
    if (!row.isValid()) {
      print('Table not found: ' + table);
      return;
    }
    for (var i = 0; i < filters.length; i++) {
      if (!row.isValidField(filters[i][0])) {
        print('Field not found: ' + table + '.' + filters[i][0]);
        return;
      }
      row.addQuery(filters[i][0], filters[i][1], filters[i][2]);
    }
    if (orderBy) row.orderBy(orderBy);
    row.setLimit(150);
    row.query();
    var count = 0;
    while (row.next()) {
      count++;
      handle(row);
    }
    if (count === 0) print('(none)');
  }

  function oneLine(value) {
    return String(value || '').replace(/\s+/g, ' ').substring(0, 900);
  }

  function rolesFor(aclId) {
    var names = [];
    var link = new GlideRecord('sys_security_acl_role');
    link.addQuery('sys_security_acl', aclId);
    link.query();
    while (link.next()) names.push(link.getDisplayValue('sys_user_role'));
    return names.join(', ') || 'no role';
  }

  function printAcl(acl) {
    print([
      acl.getDisplayValue('type'),
      acl.getDisplayValue('operation'),
      acl.getValue('name'),
      'roles: ' + rolesFor(acl.getUniqueValue()),
      acl.isValidField('decision_type') ? acl.getDisplayValue('decision_type') : '',
      'condition: ' + oneLine(acl.getValue('condition')),
      'script: ' + (acl.getValue('advanced') == '1' ? oneLine(acl.getValue('script')) : '')
    ].join(' | '));
  }

  section('Release and properties', function () {
    var names = [
      'glide.buildname',
      'glide.invalid_query.returns_no_rows',
      'glide.authenticate.basic_auth.restriction.enforce',
      'glide.authenticate.basic_auth.restriction.default_decision'
    ];
    for (var i = 0; i < names.length; i++) {
      print(names[i] + ' = ' + gs.getProperty(names[i], '(not set)'));
    }
  });

  section('Incident fields', function () {
    var incident = new GlideRecord('incident');
    var fields = ['short_description', 'description', 'category', 'urgency', 'caller_id', 'number',
      'state', 'assignment_group', 'comments', 'correlation_id', 'sys_created_on'];
    for (var i = 0; i < fields.length; i++) {
      if (!incident.isValidField(fields[i])) print('MISSING: ' + fields[i]);
    }
    print('Checked ' + fields.length + ' fields');
  });

  section('Choices', function () {
    eachRow('sys_choice', [
      ['name', 'IN', 'incident,task'],
      ['element', 'IN', 'state,category,urgency'],
      ['language', '=', 'en'],
      ['inactive', '=', false]
    ], 'element', function (choice) {
      print([choice.getValue('name'), choice.getValue('element'), choice.getValue('value'), choice.getValue('label')].join(' | '));
    });
  });

  section('Assignment groups', function () {
    eachRow('sys_user_group', [['name', 'IN', 'Hardware,Software,Network']], 'name', function (group) {
      print(group.getValue('name') + ' | active: ' + group.getDisplayValue('active'));
    });
  });

  section('Roles that exist', function () {
    eachRow('sys_user_role', [['name', 'IN',
      'itil,sn_incident_read,sn_incident_write,snc_platform_rest_api_access,snc_basic_auth_api_access']], 'name', function (role) {
      print(role.getValue('name'));
    });
  });

  section('Assignment rules', function () {
    eachRow('sysrule_assignment', [['table', '=', 'incident'], ['active', '=', true]], 'order', function (rule) {
      print([rule.getValue('order'), rule.getValue('name'), rule.getDisplayValue('group'), oneLine(rule.getValue('condition'))].join(' | '));
    });
  });

  section('Data lookups', function () {
    eachRow('dl_definition', [['source_table', 'IN', 'incident,task'], ['active', '=', true]], 'name', function (lookup) {
      print(lookup.getValue('name') + ' | ' + lookup.getValue('matcher_table'));
    });
  });

  section('Business rules that set the assignment group', function () {
    eachRow('sys_script', [['collection', 'IN', 'incident,task'], ['active', '=', true], ['when', '=', 'before'],
      ['action_insert', '=', true], ['script', 'CONTAINS', 'assignment_group']], 'order', function (rule) {
      print([rule.getValue('order'), rule.getValue('collection'), rule.getValue('name')].join(' | '));
    });
  });

  section('Business rules that filter incident queries', function () {
    eachRow('sys_script', [['collection', 'IN', 'incident,task'], ['active', '=', true],
      ['action_query', '=', true]], 'order', function (rule) {
      print([rule.getValue('collection'), rule.getValue('name'), oneLine(rule.getValue('condition')), oneLine(rule.getValue('script'))].join(' | '));
    });
  });

  section('Access rules: incident', function () {
    eachRow('sys_security_acl', [['active', '=', true], ['name', 'IN',
      'incident,incident.*,incident.comments,incident.work_notes,incident.comments_and_work_notes,' +
      'incident.caller_id,incident.correlation_id,incident.state,incident.assignment_group,' +
      'task,task.*,task.comments,task.work_notes,task.comments_and_work_notes']], 'name', printAcl);
  });

  section('Access rules: queries on any table', function () {
    eachRow('sys_security_acl', [['active', '=', true], ['name', 'IN', '*,*.*'],
      ['operation', 'IN', 'query_match,query_range']], 'name', printAcl);
  });

  section('Access rules: Table API', function () {
    eachRow('sys_security_acl', [['active', '=', true], ['name', 'CONTAINS', 'Table API']], 'name', printAcl);
  });

  gs.print(output.join('\n') + '\n\n## End of report');
})();
