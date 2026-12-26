package com.example.Ticketizer.features.theatre;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.*;

@Component
@RequiredArgsConstructor
@Slf4j
public class RedisTheatreHoldStore implements TheatreHoldStore {

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private DefaultRedisScript<Long> atomicHoldScript;

    @PostConstruct
    public void init() {
        atomicHoldScript = new DefaultRedisScript<>();
        atomicHoldScript.setLocation(new ClassPathResource("scripts/hold_seats_atomic.lua"));
        atomicHoldScript.setResultType(Long.class);
    }

    private String seatKey(String showId, String seatId) {
        return "hold:seat:" + showId + ":" + seatId;
    }

    private String holdKey(String holdId) {
        return "hold:meta:" + holdId;
    }

    @Override
    public boolean tryHoldSeats(String showId, List<String> seatIds, String holdId, String guestId, Duration ttl) {
        List<String> keys = seatIds.stream().map(id -> seatKey(showId, id)).toList();
        Long result = redisTemplate.execute(
                atomicHoldScript,
                keys,
                holdId,
                String.valueOf(ttl.toSeconds())
        );
        if (result == null || result != 1L) {
            return false;
        }

        try {
            long expiresAt = System.currentTimeMillis() + ttl.toMillis();
            HoldRecord record = new HoldRecord(holdId, showId, guestId, seatIds, expiresAt);
            redisTemplate.opsForValue().set(holdKey(holdId), objectMapper.writeValueAsString(record), ttl);
        } catch (Exception e) {
            log.error("Failed to store hold metadata for {}", holdId, e);
            releaseHold(holdId, showId, seatIds);
            return false;
        }
        return true;
    }

    @Override
    public Optional<HoldRecord> getHold(String holdId) {
        String raw = redisTemplate.opsForValue().get(holdKey(holdId));
        if (raw == null) return Optional.empty();
        try {
            return Optional.of(objectMapper.readValue(raw, HoldRecord.class));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    @Override
    public void releaseHold(String holdId, String showId, List<String> seatIds) {
        List<String> keys = new ArrayList<>();
        for (String seatId : seatIds) {
            keys.add(seatKey(showId, seatId));
        }
        keys.add(holdKey(holdId));
        redisTemplate.delete(keys);
    }

    @Override
    public Set<String> getHeldSeatIds(String showId, Set<String> allSeatIds) {
        List<String> seatList = new ArrayList<>(allSeatIds);
        List<String> keys = seatList.stream().map(id -> seatKey(showId, id)).toList();
        List<String> values = redisTemplate.opsForValue().multiGet(keys);
        Set<String> held = new HashSet<>();
        if (values != null) {
            for (int i = 0; i < seatList.size(); i++) {
                if (values.get(i) != null) {
                    held.add(seatList.get(i));
                }
            }
        }
        return held;
    }
}
