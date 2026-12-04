# Phase 4: ServiceNow access

## Concepts learned

- **Least privilege:** an account gets only the access its job needs.
- **ACL (access control rule):** ServiceNow checks these for tables and fields before allowing an action.
- **Table API:** ServiceNow's built-in REST API for reading and changing records.
- **Negative test:** a test that proves something forbidden really is refused.

## Architectural decisions

- A custom role is used because the built-in `sn_incident_read` role can also read work notes.
- The integration user is *Web service access only*, so it cannot sign in to the ServiceNow website.
- Setup is a repeatable script, which is easier to review than a long list of clicks.

## ServiceNow learning points

- A specific field rule, such as `incident.work_notes`, is used before the general `incident.*` rule.
- ServiceNow lets people edit incidents they opened. The `set opened by` Business Rule stops the integration user from gaining that access.
- A successful `PATCH` does not prove that every field changed. Read the record again to check.

## Potential production issues

- Enforced Basic Authentication restrictions can block integration accounts that are not exempt.
- Platform upgrades can change built-in access rules. Run `npm run servicenow:check` after each upgrade.
- Password changes must be coordinated with the portal's `.env` file.

## Debugging techniques

- **401** is usually a sign-in problem, and **403** is usually a permission problem.
- **500** can be temporary. The first real check returned one and the next attempt worked. Retry reads, but never automatically retry creating a ticket.
- Use **Access Analyzer** in ServiceNow to see which rule blocks a user.

## Interview questions

1. **Why not use an admin account for an integration?**
   A leaked admin password would expose the whole instance, and admin access hides missing permissions during testing.
2. **What is the difference between `caller_id`, `opened_by` and `sys_created_by`?**
   They are the person needing help, the person recorded as opening the ticket, and the account that created the record.
3. **Do ACLs stop one portal employee from seeing another's tickets?**
   No. ServiceNow sees only the integration user, so the portal must check ownership.
4. **What does *Web service access only* do?**
   It allows API access but prevents the user from signing in to the ServiceNow interface.
5. **How would you test integration permissions?**
   Test what must work and what must be refused, using the real integration account.
