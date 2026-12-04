# Architecture

Approved on 4 December 2026. Items marked **PDI check** must be confirmed in the real ServiceNow instance during Phase 4.

## Overview

```text
Browser ──> Express routes ──> Controllers ──> Services ──> ServiceNow API layer ──HTTPS──> PDI
            session, CSRF,     HTTP only       ownership,
            validation                         business rules
                                                  └──> Repositories ──> PostgreSQL
```

- ServiceNow is the only home for incidents and comments.
- PostgreSQL holds employee accounts, sessions and one-time submission keys.
- Controllers never call ServiceNow directly.

## Trust boundary

One integration account reads incidents for every employee, so ServiceNow cannot tell which employee is asking. The portal must enforce ownership:

1. Take the employee from the session, never from the browser's form data.
2. Filter ServiceNow queries by the employee's `caller_id`.
3. Check `caller_id` again on every returned row, because an invalid ServiceNow filter can return unfiltered rows.
4. Return 404 for another employee's ticket.

## Decisions

| Decision | Reason |
|---|---|
| Integration user is *Web service access only* | Basic Authentication remains available to these accounts when ServiceNow enforces its restriction |
| Scripted REST API for comment history | Direct `sys_journal_field` access could expose work notes |
| `submission_keys` table | Stops simultaneous duplicate submissions |
| Submission key stored in `correlation_id` | After a timeout, the portal can look for the ticket without resending it |
| Portal adds the employee's name to comments | ServiceNow records the integration user as the author |
| Assignment map stored in a system property | Avoids hardcoded `sys_id` values |

## Writable incident fields

- **Create:** `short_description`, `description`, `category`, `urgency`, `caller_id`, `correlation_id`
- **Update:** `comments`

## Database

| Table | Purpose | Key rules |
|---|---|---|
| `employees` | Portal accounts | Unique email ignoring case; unique ServiceNow `sys_id` |
| `session` | Login sessions | Layout required by `connect-pg-simple` |
| `submission_keys` | Duplicate protection | Each key can be inserted once |

## Planned routes

| Route | Access |
|---|---|
| `GET /health`, `GET /login`, `POST /login` | Public |
| `POST /logout`, `GET /dashboard` | Signed in |
| `GET /tickets`, `GET /tickets/new`, `POST /tickets` | Signed in |
| `GET /tickets/:sysId`, `POST /tickets/:sysId/comments` | Ticket owner |

## PDI checks

Confirmed on 5 December 2026:

- The instance runs Brazil and enforces the Basic Authentication restriction.
- Categories are `hardware`, `software` and `network`. Urgency is 1 (high) to 3 (low).
- States are 1 New, 2 In Progress, 3 On Hold, 6 Resolved, 7 Closed and 8 Canceled.
- The three assignment groups exist, and there are no active incident assignment rules.
- The restricted role can do its job. See [ServiceNow setup](servicenow-setup.md).

Still to check:

- Whether the **Assignment Lookup** data lookup changes our assignments (Phase 8)
- On Hold behaviour when the integration user adds a comment (Phase 7)
