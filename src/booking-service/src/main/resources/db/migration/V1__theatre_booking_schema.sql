-- Theatre 3D Booking Schema (Flyway V1)
CREATE TABLE IF NOT EXISTS theatre_shows (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    hall_id VARCHAR(64) NOT NULL,
    price_standard INTEGER NOT NULL,
    price_premium INTEGER NOT NULL,
    price_vip INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS theatre_bookings (
    id VARCHAR(64) PRIMARY KEY,
    show_id VARCHAR(64) NOT NULL REFERENCES theatre_shows(id),
    guest_id VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL,
    total_amount INTEGER NOT NULL,
    idempotency_key VARCHAR(128) UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS theatre_booked_seats (
    id BIGSERIAL PRIMARY KEY,
    show_id VARCHAR(64) NOT NULL REFERENCES theatre_shows(id),
    seat_id VARCHAR(32) NOT NULL,
    booking_id VARCHAR(64) NOT NULL REFERENCES theatre_bookings(id),
    CONSTRAINT uq_theatre_booked_seat UNIQUE (show_id, seat_id)
);

CREATE INDEX IF NOT EXISTS idx_theatre_bookings_guest ON theatre_bookings(guest_id);
CREATE INDEX IF NOT EXISTS idx_theatre_booked_seats_show ON theatre_booked_seats(show_id);

INSERT INTO theatre_shows (id, title, start_time, hall_id, price_standard, price_premium, price_vip)
VALUES
    ('show-1', 'Dune: Part Two — IMAX Laser', '2026-12-26T19:30:00+05:30', 'hall-1', 220, 340, 490),
    ('show-2', 'Interstellar — 10th Anniversary', '2026-12-26T22:15:00+05:30', 'hall-1', 200, 310, 450),
    ('show-3', 'Blade Runner 2049 — Midnight Cut', '2026-12-27T00:30:00+05:30', 'hall-1', 180, 280, 420)
ON CONFLICT (id) DO NOTHING;
