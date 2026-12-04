-- Up Migration
-- Column names and types are required by connect-pg-simple.
CREATE TABLE session (
  sid    varchar      PRIMARY KEY,
  sess   json         NOT NULL,
  expire timestamp(6) NOT NULL
);

CREATE INDEX session_expire_idx ON session (expire);

-- Down Migration
DROP TABLE session;
