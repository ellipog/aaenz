-- Conversations, drafts and OAuth for the MCP. Run once on a database made from the first schema.

ALTER TABLE messages ADD COLUMN thread_id TEXT;
ALTER TABLE messages ADD COLUMN bcc TEXT;
ALTER TABLE messages ADD COLUMN sent_via TEXT;

CREATE INDEX IF NOT EXISTS messages_thread ON messages (thread_id, date);
CREATE INDEX IF NOT EXISTS messages_message_id ON messages (message_id);

CREATE TABLE IF NOT EXISTS threads (
  id TEXT PRIMARY KEY,
  subject TEXT,
  subject_key TEXT,
  participants TEXT NOT NULL DEFAULT '[]',
  archived INTEGER NOT NULL DEFAULT 0,
  labels TEXT NOT NULL DEFAULT '[]',
  last_date INTEGER NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS threads_last ON threads (archived, last_date DESC);
CREATE INDEX IF NOT EXISTS threads_subject_key ON threads (subject_key);

CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY,
  thread_id TEXT,
  reply_to TEXT,
  to_addr TEXT,
  cc TEXT,
  bcc TEXT,
  subject TEXT,
  text TEXT,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  created_via TEXT
);

CREATE TABLE IF NOT EXISTS oauth_clients (
  id TEXT PRIMARY KEY,
  name TEXT,
  redirect_uris TEXT NOT NULL,
  created INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_codes (
  hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  challenge TEXT NOT NULL,
  scope TEXT,
  resource TEXT,
  expires INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS oauth_grants (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  scope TEXT,
  created INTEGER NOT NULL,
  last_used INTEGER,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS oauth_tokens (
  hash TEXT PRIMARY KEY,
  grant_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('access', 'refresh')),
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS oauth_tokens_grant ON oauth_tokens (grant_id);
