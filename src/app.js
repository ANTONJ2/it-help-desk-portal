import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import { helmetOptions } from './config/security.js';
import { sessionMiddleware } from './config/session.js';
import { createAuthController } from './controllers/authController.js';
import { createTicketController } from './controllers/ticketController.js';
import { csrfProtection } from './middleware/csrf.js';
import { currentEmployee } from './middleware/currentEmployee.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { createEmployeeRepository } from './repositories/employeeRepository.js';
import { createSubmissionRepository } from './repositories/submissionRepository.js';
import { authRoutes } from './routes/authRoutes.js';
import { systemRoutes } from './routes/systemRoutes.js';
import { ticketRoutes } from './routes/ticketRoutes.js';
import { createAuthService } from './services/authService.js';
import { createTicketService } from './services/ticketService.js';
import { viewHelpers } from './utils/viewHelpers.js';

const pathTo = (relative) => fileURLToPath(new URL(relative, import.meta.url));

/**
 * Builds the Express app without starting it. Dependencies are passed in so
 * tests can supply their own. Middleware runs in the order listed here.
 */
export function createApp({ config, db, logger, incidents, comments }) {
  const app = express();
  const employees = createEmployeeRepository(db);
  const authController = createAuthController({ authService: createAuthService(employees), logger });
  const tickets = createTicketService({
    incidents, comments, submissions: createSubmissionRepository(db), logger,
  });

  app.set('view engine', 'ejs');
  app.set('views', pathTo('./views'));
  Object.assign(app.locals, viewHelpers);
  app.set('trust proxy', config.trustProxyHops);

  app.use(requestLogger(logger));
  app.use(helmet(helmetOptions(config.isProduction)));
  app.use(express.static(pathTo('../public')));
  app.use(systemRoutes({ db, logger }));

  // Everything below can use the session.
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(sessionMiddleware({ config, db, logger }));
  app.use(currentEmployee(employees));
  app.use(csrfProtection);

  app.use(authRoutes(authController));
  app.use(ticketRoutes(createTicketController({ tickets, logger })));

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}
