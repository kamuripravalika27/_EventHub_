-- EventHub Initial PostgreSQL Schema
-- Supports exact seat-level concurrency control, 2-minute holds, idempotent bookings, and inventory reconciliation

CREATE TABLE IF NOT EXISTS schema_migrations (
  filename VARCHAR(255) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL CHECK (length(trim(name)) > 0),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'organiser')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- 2. Events
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL CHECK (length(trim(name)) > 0),
  description TEXT NOT NULL DEFAULT '',
  event_date TIMESTAMPTZ NOT NULL,
  venue VARCHAR(255) NOT NULL CHECK (length(trim(venue)) > 0),
  capacity INTEGER NOT NULL CHECK (capacity > 0 AND capacity <= 5000),
  category VARCHAR(80) NOT NULL DEFAULT 'General',
  image_url TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  organiser_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_event_date ON events (event_date);
CREATE INDEX IF NOT EXISTS idx_events_organiser_id ON events (organiser_id);
CREATE INDEX IF NOT EXISTS idx_events_status ON events (status);

-- 3. Holds (2-minute temporary seat reservations)
CREATE TABLE IF NOT EXISTS holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  seat_count INTEGER NOT NULL CHECK (seat_count > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'confirmed', 'cancelled', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_holds_user_id ON holds (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_holds_event_status_expires ON holds (event_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_holds_active_expires ON holds (expires_at) WHERE status = 'active';

-- 4. Bookings (Confirmed or cancelled reservations with idempotency guarantee)
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  hold_id UUID NOT NULL UNIQUE REFERENCES holds(id) ON DELETE RESTRICT,
  seat_count INTEGER NOT NULL CHECK (seat_count > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  idempotency_key VARCHAR(255) NOT NULL CHECK (length(trim(idempotency_key)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_bookings_user_idempotency UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON bookings (event_id, status);

-- 5. Event Seats (Exact seat-level inventory and row-level lock target)
CREATE TABLE IF NOT EXISTS event_seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  seat_number INTEGER NOT NULL CHECK (seat_number > 0),
  row_label VARCHAR(8) NOT NULL,
  col_number INTEGER NOT NULL CHECK (col_number > 0),
  seat_label VARCHAR(16) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'held', 'booked')),
  hold_id UUID REFERENCES holds(id) ON DELETE SET NULL,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  CONSTRAINT uq_event_seats_number UNIQUE (event_id, seat_number),
  CONSTRAINT uq_event_seats_label UNIQUE (event_id, seat_label),
  CONSTRAINT chk_event_seat_ownership CHECK (
    (status = 'available' AND hold_id IS NULL AND booking_id IS NULL) OR
    (status = 'held' AND hold_id IS NOT NULL AND booking_id IS NULL) OR
    (status = 'booked' AND booking_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_event_seats_event_status ON event_seats (event_id, status, seat_number);
CREATE INDEX IF NOT EXISTS idx_event_seats_hold_id ON event_seats (hold_id) WHERE hold_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_event_seats_booking_id ON event_seats (booking_id) WHERE booking_id IS NOT NULL;

-- 6. Hold Seats & Booking Seats (Immutable historical seat mapping)
CREATE TABLE IF NOT EXISTS hold_seats (
  hold_id UUID NOT NULL REFERENCES holds(id) ON DELETE CASCADE,
  seat_id UUID NOT NULL REFERENCES event_seats(id) ON DELETE CASCADE,
  PRIMARY KEY (hold_id, seat_id)
);

CREATE TABLE IF NOT EXISTS booking_seats (
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id UUID NOT NULL REFERENCES event_seats(id) ON DELETE CASCADE,
  PRIMARY KEY (booking_id, seat_id)
);
