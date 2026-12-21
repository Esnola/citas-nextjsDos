-- Solo teléfonos autorizados pueden pedir cita; acceso por código de WhatsApp.
CREATE TABLE allowed_phones (
  phone_e164 TEXT PRIMARY KEY CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  label TEXT NOT NULL DEFAULT '' CHECK (length(label) <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE phone_login_codes (
  phone_e164 TEXT PRIMARY KEY CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE,DELETE ON allowed_phones TO citas_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON phone_login_codes TO citas_app;
