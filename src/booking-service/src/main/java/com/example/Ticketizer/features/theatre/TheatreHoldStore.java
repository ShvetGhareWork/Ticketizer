package com.example.Ticketizer.features.theatre;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

public interface TheatreHoldStore {
    boolean tryHoldSeats(String showId, List<String> seatIds, String holdId, String guestId, Duration ttl);
    Optional<HoldRecord> getHold(String holdId);
    void releaseHold(String holdId, String showId, List<String> seatIds);
    Set<String> getHeldSeatIds(String showId, Set<String> allSeatIds);

    record HoldRecord(String holdId, String showId, String guestId, List<String> seatIds, long expiresAtEpochMs) {}
}
