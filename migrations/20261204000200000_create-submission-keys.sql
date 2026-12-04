-- Up Migration
-- Each form gets one key. The primary key lets only one submission use it.
CREATE TABLE submission_keys (
  key         uuid        PRIMARY KEY,
  employee_id integer     NOT NULL REFERENCES employees (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Down Migration
DROP TABLE submission_keys;
