# IT Help Desk Portal

An employee help desk portal built with Node.js, Express and PostgreSQL, using ServiceNow as the ticketing system.

**Status:** Phase 7 of 10. Employees can raise tickets, follow them and exchange comments with support.

## Set up on Windows

You need Node.js 24 or later and PostgreSQL 18. In the project folder, run:

```powershell
npm install
npm run db:setup     # asks for your postgres password once
npm run db:migrate
```

Next, follow [ServiceNow setup](docs/servicenow-setup.md). It also creates the account you sign in with. Then start the portal:

```powershell
npm run dev
```

Open <http://localhost:3000>. Press `Ctrl+C` to stop.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start and restart when code changes |
| `npm start` | Start normally |
| `npm run employee:save` | Create an employee, or update the one with the same email |
| `npm run servicenow:check` | Check what the ServiceNow integration user can do |
| `npm run -s servicenow:installer` | Print the script that installs the portal's ServiceNow code |
| `npm test` | Run the automated tests |
| `npm run test:live` | Test the real ServiceNow instance. Creates one labelled ticket. |
| `npm run lint` | Check code quality |
| `npm run db:migrate` | Apply database changes |
| `npm run db:rollback` | Undo the latest database change. **Deletes the data in any table it removes.** |

## Documents

- [Architecture](docs/architecture.md)
- [ServiceNow setup](docs/servicenow-setup.md)
- [Phase 1 learning notes](docs/learning/phase-01.md)
- [Phase 2 learning notes](docs/learning/phase-02.md)
- [Phase 3 learning notes](docs/learning/phase-03.md)
- [Phase 4 learning notes](docs/learning/phase-04.md)
- [Phase 5 learning notes](docs/learning/phase-05.md)
- [Phase 6 learning notes](docs/learning/phase-06.md)
- [Phase 7 learning notes](docs/learning/phase-07.md)
