# Phase 3: Sign-in and sessions

## Concepts learned

- **Password hashing:** bcrypt stores a one-way result, so the database never holds the password.
- **Session:** a server-side record of who is signed in. The browser holds only a signed ID.
- **CSRF:** another website tricking a signed-in browser into sending a form. A secret token in each form blocks it.
- **Authentication and authorization:** the first proves who you are, and the second decides what you may do.

## How a request is checked

1. `sessionMiddleware` loads the session from PostgreSQL.
2. `currentEmployee` loads the employee and checks that the account is active.
3. `csrfProtection` checks the token on submitted forms.
4. `requireEmployee` sends signed-out visitors to the sign-in page.

## Architectural decisions

- The session stores the employee ID, not a copy of the account. Deactivation therefore works on the next request.
- Sessions end after 30 idle minutes or 8 hours in total.
- Failed sign-ins are limited by network address and email together, so an attacker cannot easily lock out an employee.
- Every sign-in failure shows the same message, which does not reveal who has an account.

## ServiceNow learning points

- Each portal account stores the `sys_id` of a ServiceNow user. Later phases use it as `caller_id`.
- The browser never sends this value, so an employee cannot raise a ticket as someone else.

## Potential production issues

- Sign-in limits are kept in memory. They reset on restart and are not shared between servers.
- Production cookies need HTTPS. Behind a reverse proxy, set `TRUST_PROXY_HOPS` or sign-in will not work.
- Changing `SESSION_SECRET` signs everyone out.

## Debugging techniques

- **Returned to the sign-in page:** check that the browser accepted the `helpdesk.sid` cookie.
- **"Request not accepted":** the form's session probably expired. Reload the page and submit it again.
- **"Too many attempts":** wait 15 minutes, or restart the portal during development.

## Interview questions

1. **Why change the session ID after sign-in?**
   It prevents session fixation, where an attacker makes a victim use an ID the attacker already knows.
2. **Why use bcrypt instead of SHA-256 for passwords?**
   bcrypt is deliberately slow and adds a salt, which makes guessing stolen hashes much harder.
3. **What do `HttpOnly`, `Secure` and `SameSite` do?**
   They block access from page scripts, require HTTPS, and limit when other sites can cause the cookie to be sent.
4. **Why compare a password when the email does not exist?**
   Skipping the slow comparison would make the response faster and reveal that there is no account.
5. **How does this compare with enterprise ServiceNow portals?**
   They normally use single sign-on, but still need a trusted link between the signed-in person and a `sys_user` record.
