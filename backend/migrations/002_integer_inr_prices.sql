-- Up Migration

ALTER TABLE events
  ALTER COLUMN ticket_price TYPE INTEGER USING ROUND(ticket_price)::INTEGER;

ALTER TABLE bookings
  ALTER COLUMN total_price TYPE BIGINT USING ROUND(total_price)::BIGINT;

-- Down Migration

ALTER TABLE bookings
  ALTER COLUMN total_price TYPE NUMERIC(12, 2) USING total_price::NUMERIC(12, 2);

ALTER TABLE events
  ALTER COLUMN ticket_price TYPE NUMERIC(10, 2) USING ticket_price::NUMERIC(10, 2);
