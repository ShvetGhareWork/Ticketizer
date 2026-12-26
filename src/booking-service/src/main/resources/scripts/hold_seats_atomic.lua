-- Atomic all-or-nothing multi-seat hold with 5-minute TTL (300s)
-- KEYS[1..N]: hold:seat:{showId}:{seatId}
-- ARGV[1]: holdId
-- ARGV[2]: ttlSeconds (e.g. 300)

local holdId = ARGV[1]
local ttl = tonumber(ARGV[2])

-- Phase 1: verify all seats are free
for i = 1, #KEYS do
    if redis.call('EXISTS', KEYS[i]) == 1 then
        return 0
    end
end

-- Phase 2: lock all seats atomically with TTL
for i = 1, #KEYS do
    redis.call('SET', KEYS[i], holdId, 'EX', ttl)
end

return 1
