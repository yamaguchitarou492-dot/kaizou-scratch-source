-- Kaizou-Scratch — D1 schema (mirrors the old data/*.json stores)

CREATE TABLE IF NOT EXISTS users (
  username_key  TEXT PRIMARY KEY,   -- lowercase, unique
  username      TEXT NOT NULL,      -- display name
  password_hash TEXT NOT NULL,      -- pbkdf2$iter$salt$hash
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  owner         TEXT NOT NULL,
  owner_key     TEXT NOT NULL,
  shared        INTEGER NOT NULL DEFAULT 0,
  has_thumbnail INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_owner  ON projects(owner_key);
CREATE INDEX IF NOT EXISTS idx_projects_shared ON projects(shared);

CREATE TABLE IF NOT EXISTS fonts (
  hash       TEXT PRIMARY KEY,      -- sha256 of the font bytes (de-dup key)
  family     TEXT NOT NULL,
  ext        TEXT NOT NULL,
  format     TEXT NOT NULL,
  size       INTEGER NOT NULL,
  uploader   TEXT,
  created_at INTEGER NOT NULL
);
