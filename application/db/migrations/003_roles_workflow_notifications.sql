-- Migration 003: Three roles (user, technician, admin), extended lifecycle,
-- resolution validation workflow, user profiles, location/equipment, and internal notifications.
-- Incremental and non-destructive: preserves all existing data.

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_constraint_1;
ALTER TABLE users
  ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'technician', 'admin'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS department VARCHAR(100);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone VARCHAR(40);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS location VARCHAR(120);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_status_check;
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_constraint_1;
ALTER TABLE tickets
  ADD CONSTRAINT tickets_status_check CHECK (
    status IN ('open', 'assigned', 'in_progress', 'pending', 'resolved', 'closed')
  );

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_note TEXT;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_status VARCHAR(30) NOT NULL DEFAULT 'none'
    CHECK (resolution_status IN ('none', 'pending_validation', 'approved', 'rejected'));

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_submitted_at TIMESTAMPTZ;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_reviewed_at TIMESTAMPTZ;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS resolution_review_note TEXT;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS location VARCHAR(150);

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS equipment VARCHAR(150);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(60) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  ticket_id INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_tickets_resolution_status ON tickets(resolution_status);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read, created_at);
