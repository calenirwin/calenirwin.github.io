-- Bulletin: one tldraw document for the owner and the public slice derived from it.
CREATE TABLE IF NOT EXISTS bulletin_document (
  id TEXT PRIMARY KEY,
  snapshot TEXT NOT NULL,
  public_items TEXT NOT NULL DEFAULT '[]',
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- Images uploaded to R2 under bulletin/<key>; is_public mirrors the public slice.
CREATE TABLE IF NOT EXISTS bulletin_media (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
