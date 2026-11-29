BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'writer';

UPDATE users SET role = 'writer' WHERE role IS NULL;
ALTER TABLE users
  ALTER COLUMN role SET DEFAULT 'writer',
  ALTER COLUMN role SET NOT NULL;

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
UPDATE users SET role = 'admin' WHERE role = 'reviewer';
UPDATE users SET role = 'writer' WHERE role IS NULL OR role NOT IN ('writer', 'admin');
ALTER TABLE users
  ALTER COLUMN role SET DEFAULT 'writer',
  ALTER COLUMN role SET NOT NULL,
  ADD CONSTRAINT users_role_check CHECK (role IN ('writer', 'admin'));

CREATE TABLE IF NOT EXISTS blogs (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL,
  author_id INTEGER NOT NULL REFERENCES users(id),
  reviewer_id INTEGER REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'published', 'rejected')),
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ
);

ALTER TABLE blogs
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS blogs_author_updated_at_idx
  ON blogs (author_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS blogs_status_submitted_at_idx
  ON blogs (status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS blogs_reviewer_status_idx
  ON blogs (reviewer_id, status);
CREATE INDEX IF NOT EXISTS blogs_status_published_at_idx
  ON blogs (status, published_at DESC);

COMMIT;
