# Phase 2: Foundation

## Concepts learned

- **Middleware:** functions that handle a request in order. `src/app.js` shows the order.
- **Environment variables:** settings kept outside the code, so secrets are not committed.
- **Connection pool:** a set of database connections that requests share.
- **Migration:** a versioned database change that can be repeated on another machine.

## Architectural decisions

- `app.js` builds the application and `server.js` starts it, so tests can use the app without opening a fixed port.
- The portal uses its own database login instead of the `postgres` administrator.
- Important rules, such as unique emails, are enforced by the database as well as the code.

## ServiceNow learning points

- A `sys_id` is a 32-character identifier. The database rejects values in any other format.
- A unique `servicenow_sys_id` stops two portal accounts from acting as the same ServiceNow user.

## Potential production issues

- Library errors can carry private data. Testing showed `pg` adding connection details to an error, so the logger now keeps only safe fields.
- Rolling back a migration that created a table deletes that table's data.
- A `.env` file suits local development. Production systems normally use a secret manager.

## Debugging techniques

- Open `/health`. A 503 response means the portal cannot reach PostgreSQL.
- Copy the reference from an error page and search for it in the logs as `requestId`.
- `ECONNREFUSED` means nothing is listening at that address. Check that the `postgresql-x64-18` Windows service is running.

## Interview questions

1. **Why does middleware order matter?**
   Each function runs in sequence. Security headers must be set before a page is sent, and error handlers come last.
2. **How do parameterized queries prevent SQL injection?**
   The SQL and the values are sent separately, so a value cannot become part of the command.
3. **Why enforce uniqueness in the database?**
   Two requests can both pass a check in code. A unique constraint lets only one succeed.
4. **Why separate liveness from dependency checks in larger systems?**
   Restarting the app does not fix a broken database, so the two failures need different responses.
5. **What does a Content Security Policy do?**
   It limits where the browser may load scripts and other files from, which reduces the impact of XSS.
