-- Up Migration

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_email_lowercase_check CHECK (email = lower(email)),
  CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'))
);

CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_code TEXT NOT NULL,
  name TEXT NOT NULL,
  venue TEXT NOT NULL,
  category TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ticket_price NUMERIC(10, 2) NOT NULL,
  seats_available INTEGER NOT NULL,
  deleted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT events_event_code_unique UNIQUE (event_code),
  CONSTRAINT events_event_code_uppercase_check CHECK (event_code = upper(event_code)),
  CONSTRAINT events_ticket_price_check CHECK (ticket_price >= 0),
  CONSTRAINT events_seats_available_check CHECK (seats_available >= 0)
);

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  event_id UUID NOT NULL,
  tickets INTEGER NOT NULL,
  total_price NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL,
  booked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ NULL,
  CONSTRAINT bookings_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT bookings_event_id_fkey FOREIGN KEY (event_id) REFERENCES events (id),
  CONSTRAINT bookings_tickets_check CHECK (tickets >= 1),
  CONSTRAINT bookings_total_price_check CHECK (total_price >= 0),
  CONSTRAINT bookings_status_check CHECK (status IN ('confirmed', 'cancelled'))
);

CREATE INDEX idx_events_starts_at ON events (starts_at);
CREATE INDEX idx_bookings_user_id ON bookings (user_id);
CREATE INDEX idx_bookings_event_id ON bookings (event_id);

-- Down Migration

DROP INDEX IF EXISTS idx_bookings_event_id;
DROP INDEX IF EXISTS idx_bookings_user_id;
DROP INDEX IF EXISTS idx_events_starts_at;

DROP TABLE IF EXISTS bookings;
DROP TABLE IF EXISTS events;
DROP TABLE IF EXISTS users;
