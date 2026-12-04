# Phase 5: ServiceNow integration layer

## Concepts learned

- **Integration layer:** one place that knows how to talk to another system. The rest of the portal uses simple functions.
- **Mapping:** converting names and formats, such as `short_description` to `title`.
- **Timeout:** a limit on waiting, so a slow system does not block the portal.
- **Idempotency:** repeating an action without creating a duplicate result.

## The files

| File in `src/servicenow/` | Responsibility |
|---|---|
| `incidentApi.js` | Create, list, find and comment on incidents. Start reading here. |
| `client.js` | Send requests, handle timeouts and retry failed reads once |
| `queryBuilder.js` | Build safe ServiceNow queries |
| `mappers.js` | List the fields to request and convert the results |
| `errors.js` | Turn every failure into one error type |
| `userApi.js` | Check that a ServiceNow user exists |

## Architectural decisions

- Every incident function requires the employee's ServiceNow ID.
- Each returned incident is checked again, and an incident for someone else causes an error.
- Reads can be retried. Creating tickets and adding comments are never retried.
- Automated tests use a fake ServiceNow server, so they are fast and repeatable.

## ServiceNow learning points

- In an encoded query, `^` means AND and `^OR` applies to the condition just before it.
- ServiceNow runs query values that start with `javascript:`, so the portal refuses them.
- `sysparm_display_value=all` returns both the stored value and the label people see.
- Stored dates are in UTC.

## Potential production issues

- A timeout does not show whether ServiceNow saved the ticket. The portal can search for its submission key.
- ServiceNow may limit the number of requests, which appears as status 429.

## Debugging techniques

- Search the logs for `ServiceNow request` to see each status and duration.
- Run `npm run test:live` to test the real instance. It creates one ticket named `[Portal live test] Safe to delete`.
- If normal tests pass but live tests fail, look at ServiceNow settings or permissions first.

## Interview questions

1. **Why separate the integration layer from controllers?**
   ServiceNow changes stay in one place, and the layer can be tested without web pages.
2. **Why retry a failed read but not a failed create?**
   Repeating a read changes nothing. Repeating a create could produce two tickets.
3. **What is encoded query injection?**
   User text containing `^` can add conditions to a ServiceNow query, much like SQL injection.
4. **Why check ownership after filtering by owner?**
   ServiceNow can ignore an invalid filter and return rows that should have been excluded.
5. **Why use both fake and live tests?**
   Fake tests can produce rare failures on demand. Live tests prove that the assumptions about ServiceNow are correct.
