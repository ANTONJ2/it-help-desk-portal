# Phase 7: Ticket details and comments

## Concepts learned

- **Scripted REST API:** a custom ServiceNow endpoint that returns exactly the data you choose.
- **Journal field:** a field such as `comments` whose entries are stored as a history.
- **Object-level authorization:** checking access to each record, as well as to the page.

## How comments travel

1. The portal checks that the employee owns the ticket.
2. It adds the comment through the Table API, changing only `comments`.
3. It reads the history through the endpoint in `servicenow/source/comment-history.js`.

## Architectural decisions

- Public comments and work notes share the `sys_journal_field` table. The custom endpoint returns only comments, so the portal never needs access to that table.
- ServiceNow records `helpdesk.portal` as the author. The portal adds a first line such as `[Portal] Asha Rao`, and trusts it only on comments from that user.
- The ticket page still opens if only the comments fail to load.

## ServiceNow learning points

- `GlideRecord` ignores access rules, so the endpoint checks the role and the caller itself.
- `[code]` tags make ServiceNow show a comment as HTML. The portal breaks these tags in employees' comments.
- ServiceNow accepts an update to a closed ticket but may ignore the comment, so the portal checks the status first.

## Potential production issues

- ServiceNow's audit history shows the integration user. The employee's name is only in the comment text.
- ServiceNow rules that react to the caller's own updates may not run for portal comments. Test this with an On Hold ticket.
- Only the newest 200 comments are shown.

## Debugging techniques

- **"We could not load the comments":** check `SERVICENOW_COMMENTS_PATH` in `.env`, restart the portal, then search the logs for `Could not load comments`.
- **Status 403 from the endpoint:** check that `helpdesk.portal` has the `helpdesk_portal_integration` role.
- **A comment is missing:** check that the agent used **Additional comments**, not **Work notes**.

## Interview questions

1. **When would you use a Scripted REST API instead of the Table API?**
   When the Table API would expose too much data, or when one request needs custom rules.
2. **How are comments and work notes stored?**
   Both are rows in `sys_journal_field`, separated by the `element` value.
3. **Why return 404 for someone else's ticket?**
   It does not reveal that the ticket exists.
4. **What is the drawback of a shared integration account?**
   ServiceNow cannot record which employee made a change. OAuth with individual users would solve this.
5. **Does GlideRecord enforce ACLs?**
   No. Use `GlideRecordSecure`, or check access in the script.
