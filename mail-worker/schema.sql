CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  folder TEXT NOT NULL CHECK (folder IN ('inbox', 'sent')),
  from_addr TEXT,
  from_name TEXT,
  to_addr TEXT,
  cc TEXT,
  subject TEXT,
  date INTEGER NOT NULL,
  text TEXT,
  html TEXT,
  attachments TEXT,
  message_id TEXT,
  in_reply_to TEXT,
  refs TEXT,
  size INTEGER,
  unread INTEGER NOT NULL DEFAULT 0,
  provider_id TEXT,
  error TEXT
);

CREATE INDEX IF NOT EXISTS messages_folder_date ON messages (folder, date DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
