-- ย้ายจาก Supabase (Postgres) มา D1 (SQLite)
-- jsonb / text[] เก็บเป็น JSON text, boolean เก็บเป็น 0/1 — แปลงกลับใน src/lib/db.ts
CREATE TABLE projects (
  id TEXT PRIMARY KEY NOT NULL,
  title_th TEXT NOT NULL,
  title_en TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'others' CHECK (category IN ('commercial', 'cafe', 'residential', 'others')),
  location_th TEXT,
  location_en TEXT,
  area_sqm INTEGER,
  year TEXT,
  description_th TEXT,
  description_en TEXT,
  content_th TEXT,
  content_en TEXT,
  cover_image TEXT,
  images TEXT DEFAULT '[]',
  image_groups TEXT DEFAULT '[]',
  seo_title TEXT,
  seo_description TEXT,
  seo_keywords TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  sort_order INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_projects_status_sort ON projects (status, sort_order);

CREATE TABLE articles (
  id TEXT PRIMARY KEY NOT NULL,
  title_th TEXT NOT NULL,
  title_en TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT,
  excerpt_th TEXT,
  excerpt_en TEXT,
  content_th TEXT,
  content_en TEXT,
  cover_image TEXT,
  seo_title TEXT,
  seo_description TEXT,
  seo_keywords TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_articles_status_published ON articles (status, published_at);

CREATE TABLE media (
  id TEXT PRIMARY KEY NOT NULL,
  filename TEXT,
  url TEXT NOT NULL,
  folder TEXT,
  size_bytes INTEGER,
  mime_type TEXT,
  width INTEGER,
  height INTEGER,
  alt_text TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE messages (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  project_type TEXT,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_messages_created_at ON messages (created_at DESC);

CREATE TABLE site_settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE page_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
