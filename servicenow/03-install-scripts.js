/*
 * Installs or updates the portal's scripts in ServiceNow. Safe to run again.
 * Do not paste this file directly. This command adds the files from "source"
 * and copies the complete script:
 *
 *   npm run -s servicenow:installer | Set-Clipboard
 */
(function installScripts() {
  var output = [];

  function print(text) {
    output.push(text);
  }

  // Updates the record that matches "keys", or creates it. Returns its sys_id.
  function saveRecord(table, keys, values) {
    var row = new GlideRecord(table);
    for (var key in keys) row.addQuery(key, keys[key]);
    row.query();
    var exists = row.next();
    if (!exists) {
      row.initialize();
      for (var name in keys) row.setValue(name, keys[name]);
    }
    for (var field in values) row.setValue(field, values[field]);
    var id = exists ? row.update() : row.insert();
    if (!id) throw 'Could not save a record in ' + table + '. Is security_admin elevated?';
    print((exists ? 'Updated  ' : 'Created  ') + table + ': ' + (values.name || keys.name));
    return String(id);
  }

  try {
    var apiId = saveRecord('sys_ws_definition', { service_id: 'helpdesk_portal' }, {
      name: 'Help Desk Portal',
      short_description: 'Public incident comments for the IT Help Desk Portal',
      active: true
    });
    saveRecord('sys_ws_operation', { web_service_definition: apiId, name: 'Comment history' }, {
      http_method: 'GET',
      relative_path: '/callers/{caller_id}/incidents/{incident_id}/comments',
      operation_script: SOURCES['comment-history.js'],
      active: true
    });

    var api = new GlideRecord('sys_ws_definition');
    api.get(apiId);
    print('\nInstall finished. Put this line in the .env file:');
    print('SERVICENOW_COMMENTS_PATH=' + api.getValue('base_uri'));
  } catch (err) {
    print('\nSTOPPED: ' + err);
  }

  gs.print('\n' + output.join('\n'));
})();
