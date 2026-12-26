-- 1. Zero Overselling Proof: must return 0 rows
SELECT show_id, seat_id, COUNT(*) AS duplicate_count
FROM theatre_booked_seats
GROUP BY show_id, seat_id
HAVING COUNT(*) > 1;

-- 2. Legacy bookings table duplicate check: must return 0 rows
SELECT show_id, seat_id, COUNT(*) AS duplicate_count
FROM bookings
WHERE status = 'CONFIRMED'
GROUP BY show_id, seat_id
HAVING COUNT(*) > 1;

-- 3. Single winner check for the contended show
SELECT id, show_id, guest_id, status, total_amount, created_at
FROM theatre_bookings
ORDER BY created_at DESC
LIMIT 20;

-- 4. PostgreSQL active connection / health check
SELECT count(*) AS active_connections, state
FROM pg_stat_activity
WHERE datname = 'ticketflow'
GROUP BY state;
