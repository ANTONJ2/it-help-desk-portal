# ServiceNow setup

Checked on a Brazil Personal Developer Instance (PDI) on 5 December 2026.

## 1. Create the role, users and access rules

1. Sign in as an admin. Click your profile picture, choose **Elevate role** and tick **security_admin**.
2. Open **All > System Definition > Scripts - Background**.
3. Paste `servicenow/02-setup-portal-access.js`, keep the scope as **global** and click **Run script**.
4. Copy the `sys_id` shown for Asha Rao.

The script can be run again safely. `01-inspect-instance.js` is read-only and reports the settings the design depends on.

## 2. Set the integration user's password

1. Open **All > User Administration > Users** and select `helpdesk.portal`.
2. Click **Set Password**, generate a password, copy it and save it.
3. Check that **Web service access only** is ticked and **Password needs reset** is unticked, then click **Update**.
4. In the portal's `.env` file, set `SERVICENOW_URL` to your instance address and paste the password between the quotes of `SERVICENOW_PASSWORD=''`.

## 3. Link a portal account

Run `npm run employee:save` and enter Asha's `sys_id`. Using an existing email updates that account.

## 4. Check the permissions

Run `npm run servicenow:check`. It creates one incident named `[Portal check] Safe to delete`, which an admin can delete.

## 5. Install the portal's ServiceNow scripts

1. In PowerShell, run `npm run -s servicenow:installer | Set-Clipboard`.
2. Paste into **Scripts - Background**, keep the scope as **global** and click **Run script**.
3. Copy the last line of the output, which starts with `SERVICENOW_COMMENTS_PATH=`, over the same line in `.env`.
4. Restart the portal.

Run this again whenever a file in `servicenow/source` changes.

## What the integration user may do

| Allowed | Not allowed |
|---|---|
| Read all incidents | Read work notes |
| Create incidents | Change other fields on existing incidents |
| Add comments to open incidents | Delete incidents |
| Read public comments through the portal's endpoint | Read the journal table |
| | Sign in to the ServiceNow website |

- **Custom role:** the built-in `sn_incident_read` role can also read work notes.
- **Opened by:** ServiceNow lets people edit incidents they opened. A Business Rule records the employee as the opener, so the integration user does not gain that access. **Created by** still shows `helpdesk.portal`.
- **Trust boundary:** this user can read every employee's incidents, so the portal must check ownership.

## Postman

Import both files from `postman/`. Fill in the environment, then run the requests in order. Keep the password in the environment's local value so it is not synced or shared.

## Troubleshooting

| Problem | What to check |
|---|---|
| 401 | Password, active and locked-out status, **Web service access only**, **Password needs reset** |
| 403 | The user has the `helpdesk_portal_integration` role and the setup script finished |
| A web page instead of JSON | The PDI is asleep. Open it in a browser and wait for it to wake. |
| 500 | This can be temporary. Wait a minute and run the check again. |
| Empty results | Use **Access Analyzer** in ServiceNow to test the user against the `incident` table |

Never fix a permission problem by giving this user the `admin` role.
