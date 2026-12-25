-- FolioFreq Neon Postgres Schema
-- Run once in the Neon SQL Editor (or auto-created by /api/state on first request)

CREATE TABLE IF NOT EXISTS foliofreq_profiles (
  sync_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
