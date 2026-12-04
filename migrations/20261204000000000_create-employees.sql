-- Up Migration
CREATE TABLE employees (
  id                 integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name               text        NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  email              text        NOT NULL CHECK (length(email) <= 254 AND email LIKE '%_@_%'),
  password_hash      text        NOT NULL,
  -- Links the employee to one ServiceNow sys_user record.
  servicenow_sys_id  text        NOT NULL UNIQUE CHECK (servicenow_sys_id ~ '^[0-9a-f]{32}$'),
  is_active          boolean     NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- Makes Asha@example.com and asha@example.com the same account.
CREATE UNIQUE INDEX employees_email_unique ON employees (lower(email));

CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER employees_set_updated_at
  BEFORE UPDATE ON employees
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE employees;
DROP FUNCTION set_updated_at();
