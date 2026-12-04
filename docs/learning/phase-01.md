# Phase 1: Architecture

## Concepts learned

- **System of record:** the one place where data is officially kept. Here, ServiceNow owns incidents.
- **Trust boundary:** a point where data or identity must be checked before it is relied on.
- **IDOR:** changing an ID in a URL to reach someone else's data.

## Architectural decisions

The portal uses layers so each file has one job. It does not copy incidents into PostgreSQL, so the two systems cannot disagree. The cost is that tickets are unavailable when ServiceNow is down.

## ServiceNow learning points

- `caller_id` is the person who needs help. `opened_by` is the account that created the record.
- Comments and work notes are journal fields, and their entries are stored separately from the incident.
- ACLs apply to the integration account, not to the employee using the portal.

## Potential production issues

- ServiceNow may limit how many API requests the portal can make.
- A PDI can hibernate and return a web page where the portal expects JSON.
- Basic Authentication will eventually need replacing with OAuth.

## Debugging technique

Find the failing layer first. Test ServiceNow in Postman, then the integration layer, then the web page.

## Interview questions

1. **Why not copy incidents into PostgreSQL?**
   Copies need synchronizing and can become outdated. Reading from ServiceNow keeps one source of truth.
2. **Why is a shared integration account risky?**
   It can read many employees' tickets, so a missing ownership check in the portal could expose them.
3. **Why return 404 instead of 403 for another employee's ticket?**
   A 403 confirms that the ticket exists.
4. **Why not retry a failed incident creation automatically?**
   ServiceNow may have created the incident before the connection failed, so a retry could create a duplicate.
5. **How does this relate to enterprise integrations?**
   They use the same ideas: a dedicated account, least privilege, field mapping, timeouts and a clear system of record.
