import connectPgSimple from 'connect-pg-simple';
import session from 'express-session';

const MINUTE = 60 * 1000;

export const SESSION_COOKIE = 'helpdesk.sid';
export const IDLE_LIMIT_MS = 30 * MINUTE;
export const TOTAL_LIMIT_MS = 8 * 60 * MINUTE;

/** Keeps sessions in PostgreSQL. The browser holds only a signed session ID. */
export function sessionMiddleware({ config, db, logger }) {
  const PostgresStore = connectPgSimple(session);

  return session({
    name: SESSION_COOKIE,
    secret: config.sessionSecret,
    store: new PostgresStore({
      pool: db,
      errorLog: (message, err) => logger.error({ err }, message),
    }),
    resave: false,
    saveUninitialized: false,
    rolling: true, // Each request restarts the idle limit.
    cookie: {
      httpOnly: true, // Page scripts cannot read the cookie.
      sameSite: 'lax',
      secure: config.isProduction, // Production sends it over HTTPS only.
      maxAge: IDLE_LIMIT_MS,
    },
  });
}
