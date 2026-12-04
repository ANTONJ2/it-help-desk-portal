# Phase 6: Dashboard and tickets

## Concepts learned

- **Post/Redirect/Get:** after saving a form, the server redirects to another page. Refreshing then cannot submit the form again.
- **Server-side validation:** the server checks every field, because browser checks can be bypassed.
- **Graceful failure:** pages still open with a clear message when ServiceNow is down.

## How a ticket is created

1. `ticketController.js` shows the form with a one-time submission key.
2. `ticketValidator.js` checks the fields.
3. `ticketService.js` claims the key in PostgreSQL. Only one request can succeed.
4. `incidentApi.js` creates the ticket with the signed-in employee as the caller.
5. If ServiceNow does not answer in time, the service searches for the key instead of sending the ticket again.

## Architectural decisions

- Ticket data is read from ServiceNow each time, so status changes appear after a refresh.
- The dashboard makes one request and counts the newest 500 tickets.
- Filters are kept in the page address, so a filtered list can be bookmarked.

## ServiceNow learning points

- ServiceNow can return success and still ignore fields the account may not write. Live testing found that the description and urgency of new tickets were being dropped.
- A test that uses a default value can hide this. Urgency 3 is the default, so the tests now use 2.
- The first access rule added for a field replaces the general `incident.*` rule for everyone. The setup script therefore only adds a rule beside existing ones.

## Potential production issues

- Dates use the time zone of the computer running the portal.
- Employees with more than 500 tickets would see incomplete status counts. The total stays correct.
- Every page view calls ServiceNow. A busy portal might need short-term caching.

## Debugging techniques

- **A field is empty in ServiceNow:** run `npm run servicenow:check`, which lists fields that were not saved.
- **"We could not confirm":** check My tickets, then search the logs for `could not be confirmed`.
- **A missing ticket:** check that its **Caller** is the ServiceNow user linked to the employee.

## Interview questions

1. **How do you prevent duplicate tickets?**
   Give each form a unique key, let the database accept it once, and never automatically resend a create request.
2. **Why disable the button as well?**
   It gives quick feedback, but only the server check is reliable.
3. **What is mass assignment?**
   Saving every submitted field, which lets someone set fields such as status. The portal sends only a fixed list.
4. **Why use pagination in ServiceNow?**
   It limits the data transferred and keeps pages fast.
5. **An API returned 201 but a field is blank. What do you check?**
   Field access rules, Business Rules that change the value, and the field name in the request.
