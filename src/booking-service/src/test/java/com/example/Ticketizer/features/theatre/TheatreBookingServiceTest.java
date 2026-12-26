package com.example.Ticketizer.features.theatre;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.lang.reflect.Proxy;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class TheatreBookingServiceTest {

    private TheatreBookingService service;
    private InMemoryHoldStore holdStore;
    private Map<String, TheatreBookingEntity> bookingTable;
    private List<TheatreBookedSeatEntity> bookedSeatsTable;

    @BeforeEach
    void setUp() throws Exception {
        TheatreLayoutProvider layoutProvider = new TheatreLayoutProvider();
        layoutProvider.init(); // Also validates no duplicate seat IDs in hallLayout.json

        holdStore = new InMemoryHoldStore();
        bookingTable = new ConcurrentHashMap<>();
        bookedSeatsTable = Collections.synchronizedList(new ArrayList<>());

        TheatreShowEntity show1 = TheatreShowEntity.builder()
                .id("show-1")
                .title("Dune: Part Two")
                .startTime(OffsetDateTime.now().plusHours(2))
                .hallId("hall-1")
                .priceStandard(220)
                .pricePremium(340)
                .priceVip(490)
                .build();

        TheatreShowRepository showRepo = proxyRepo(TheatreShowRepository.class, (method, args) -> {
            if ("findById".equals(method)) return Optional.ofNullable("show-1".equals(args[0]) ? show1 : null);
            if ("findAll".equals(method)) return List.of(show1);
            return null;
        });

        TheatreBookingRepository bookingRepo = proxyRepo(TheatreBookingRepository.class, (method, args) -> {
            switch (method) {
                case "save" -> {
                    TheatreBookingEntity e = (TheatreBookingEntity) args[0];
                    bookingTable.put(e.getId(), e);
                    return e;
                }
                case "findById" -> {
                    return Optional.ofNullable(bookingTable.get(args[0]));
                }
                case "findByIdempotencyKey" -> {
                    String key = (String) args[0];
                    return bookingTable.values().stream()
                            .filter(b -> key.equals(b.getIdempotencyKey()))
                            .findFirst();
                }
                default -> { return null; }
            }
        });

        AtomicLong idGen = new AtomicLong(1);
        TheatreBookedSeatRepository bookedRepo = proxyRepo(TheatreBookedSeatRepository.class, (method, args) -> {
            switch (method) {
                case "save" -> {
                    TheatreBookedSeatEntity e = (TheatreBookedSeatEntity) args[0];
                    synchronized (bookedSeatsTable) {
                        boolean dup = bookedSeatsTable.stream()
                                .anyMatch(b -> b.getShowId().equals(e.getShowId()) && b.getSeatId().equals(e.getSeatId()));
                        if (dup) throw new DataIntegrityViolationException("uq_theatre_booked_seat");
                        e.setId(idGen.getAndIncrement());
                        bookedSeatsTable.add(e);
                    }
                    return e;
                }
                case "flush" -> { return null; }
                case "findByShowId" -> {
                    String showId = (String) args[0];
                    return bookedSeatsTable.stream().filter(b -> b.getShowId().equals(showId)).toList();
                }
                case "findByBookingId" -> {
                    String bId = (String) args[0];
                    return bookedSeatsTable.stream().filter(b -> b.getBookingId().equals(bId)).toList();
                }
                case "existsByShowIdAndSeatIdIn" -> {
                    String showId = (String) args[0];
                    @SuppressWarnings("unchecked")
                    List<String> seats = (List<String>) args[1];
                    return bookedSeatsTable.stream()
                            .anyMatch(b -> b.getShowId().equals(showId) && seats.contains(b.getSeatId()));
                }
                default -> { return null; }
            }
        });

        service = new TheatreBookingService(showRepo, bookingRepo, bookedRepo, layoutProvider, holdStore);
    }

    @Test
    void hundredSimultaneousRequestsForOneSeatProduceExactlyOneHold() throws InterruptedException {
        int threads = 100;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        AtomicInteger successes = new AtomicInteger(0);
        AtomicInteger conflicts = new AtomicInteger(0);

        for (int i = 0; i < threads; i++) {
            final String guest = "guest-" + i;
            pool.submit(() -> {
                ready.countDown();
                try {
                    go.await();
                    service.createHold("show-1", guest, List.of("E7"));
                    successes.incrementAndGet();
                } catch (ResponseStatusException ex) {
                    if (ex.getStatusCode() == HttpStatus.CONFLICT) {
                        conflicts.incrementAndGet();
                    }
                } catch (InterruptedException ignored) {
                }
            });
        }

        ready.await();
        go.countDown();
        pool.shutdown();
        assertTrue(pool.awaitTermination(10, TimeUnit.SECONDS));

        assertEquals(1, successes.get(), "Exactly 1 of 100 requests must win the hold");
        assertEquals(99, conflicts.get(), "99 requests must receive CONFLICT");
    }

    @Test
    void holdExpiryRejectsPaymentAndReleasesSeat() {
        TheatreBookingService.BookingDto hold = service.createHold("show-1", "guest-a", List.of("A1", "A2"));
        assertEquals(440, hold.totalAmount()); // 2 x STANDARD (220) calculated on server

        // Simulate TTL expiry
        TheatreBookingEntity entity = bookingTable.get(hold.id());
        entity.setExpiresAt(Instant.now().minusSeconds(5));
        holdStore.expireNow(hold.id(), "show-1", List.of("A1", "A2"));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> service.payHold(hold.id(), "guest-a", "idem-1"));
        assertEquals(HttpStatus.GONE, ex.getStatusCode());
        assertEquals("EXPIRED", bookingTable.get(hold.id()).getStatus());

        // Seat is released and another guest can now hold it
        TheatreBookingService.BookingDto newHold = service.createHold("show-1", "guest-b", List.of("A1"));
        assertEquals("PENDING", newHold.status());
    }

    @Test
    void repeatedPaymentWithSameIdempotencyKeyCreatesOnlyOneBooking() {
        TheatreBookingService.BookingDto hold = service.createHold("show-1", "guest-a", List.of("H8"));
        assertEquals(490, hold.totalAmount()); // VIP = 490

        TheatreBookingService.BookingDto first = service.payHold(hold.id(), "guest-a", "idem-retry-1");
        TheatreBookingService.BookingDto second = service.payHold(hold.id(), "guest-a", "idem-retry-1");

        assertEquals("CONFIRMED", first.status());
        assertEquals(first.id(), second.id());
        assertEquals(1, bookedSeatsTable.size());
    }

    @Test
    void otherGuestCannotPayOrViewSomeoneElsesHold() {
        TheatreBookingService.BookingDto hold = service.createHold("show-1", "guest-owner", List.of("D5"));

        ResponseStatusException payEx = assertThrows(ResponseStatusException.class,
                () -> service.payHold(hold.id(), "guest-attacker", "idem-hack"));
        assertEquals(HttpStatus.FORBIDDEN, payEx.getStatusCode());

        ResponseStatusException getEx = assertThrows(ResponseStatusException.class,
                () -> service.getBooking(hold.id(), "guest-attacker"));
        assertEquals(HttpStatus.FORBIDDEN, getEx.getStatusCode());
    }

    @SuppressWarnings("unchecked")
    private <T> T proxyRepo(Class<T> iface, RepoHandler handler) {
        return (T) Proxy.newProxyInstance(
                iface.getClassLoader(),
                new Class<?>[]{iface},
                (proxy, method, args) -> handler.handle(method.getName(), args)
        );
    }

    @FunctionalInterface
    interface RepoHandler {
        Object handle(String method, Object[] args);
    }

    static class InMemoryHoldStore implements TheatreHoldStore {
        private final ConcurrentHashMap<String, String> seatLocks = new ConcurrentHashMap<>();
        private final ConcurrentHashMap<String, HoldRecord> holds = new ConcurrentHashMap<>();

        @Override
        public synchronized boolean tryHoldSeats(String showId, List<String> seatIds, String holdId, String guestId, Duration ttl) {
            for (String s : seatIds) {
                if (seatLocks.containsKey(showId + ":" + s)) return false;
            }
            for (String s : seatIds) {
                seatLocks.put(showId + ":" + s, holdId);
            }
            holds.put(holdId, new HoldRecord(holdId, showId, guestId, seatIds, System.currentTimeMillis() + ttl.toMillis()));
            return true;
        }

        @Override
        public Optional<HoldRecord> getHold(String holdId) {
            return Optional.ofNullable(holds.get(holdId));
        }

        @Override
        public void releaseHold(String holdId, String showId, List<String> seatIds) {
            for (String s : seatIds) seatLocks.remove(showId + ":" + s);
            holds.remove(holdId);
        }

        @Override
        public Set<String> getHeldSeatIds(String showId, Set<String> allSeatIds) {
            Set<String> held = new HashSet<>();
            for (String s : allSeatIds) {
                if (seatLocks.containsKey(showId + ":" + s)) held.add(s);
            }
            return held;
        }

        void expireNow(String holdId, String showId, List<String> seatIds) {
            releaseHold(holdId, showId, seatIds);
        }
    }
}
