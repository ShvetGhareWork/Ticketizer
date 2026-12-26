package com.example.Ticketizer.features.theatre;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class TheatreBookingService {

    public static final int MAX_SEATS_PER_HOLD = 6;
    public static final Duration HOLD_TTL = Duration.ofMinutes(5);

    private final TheatreShowRepository showRepository;
    private final TheatreBookingRepository bookingRepository;
    private final TheatreBookedSeatRepository bookedSeatRepository;
    private final TheatreLayoutProvider layoutProvider;
    private final TheatreHoldStore holdStore;

    public List<ShowSummaryDto> listShows() {
        return showRepository.findAll().stream()
                .sorted(Comparator.comparing(TheatreShowEntity::getStartTime))
                .map(this::toShowSummary)
                .toList();
    }

    public ShowSeatsDto getShowSeats(String showId) {
        TheatreShowEntity show = showRepository.findById(showId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Show not found"));

        Set<String> allSeatIds = layoutProvider.getAllSeatIds();
        Set<String> bookedSeatIds = new HashSet<>();
        for (TheatreBookedSeatEntity booked : bookedSeatRepository.findByShowId(showId)) {
            bookedSeatIds.add(booked.getSeatId());
        }
        Set<String> heldSeatIds = holdStore.getHeldSeatIds(showId, allSeatIds);

        Map<String, String> statuses = new LinkedHashMap<>();
        for (String seatId : allSeatIds) {
            if (bookedSeatIds.contains(seatId)) {
                statuses.put(seatId, "booked");
            } else if (heldSeatIds.contains(seatId)) {
                statuses.put(seatId, "held");
            } else {
                statuses.put(seatId, "available");
            }
        }

        return new ShowSeatsDto(toShowSummary(show), layoutProvider.getRawLayout(), statuses);
    }

    @Transactional
    public BookingDto createHold(String showId, String guestId, List<String> rawSeatIds) {
        if (guestId == null || guestId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing guest identifier");
        }
        if (rawSeatIds == null || rawSeatIds.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select at least 1 seat");
        }

        List<String> seatIds = rawSeatIds.stream().distinct().toList();
        if (seatIds.size() > MAX_SEATS_PER_HOLD) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Maximum " + MAX_SEATS_PER_HOLD + " seats per hold");
        }
        for (String seatId : seatIds) {
            if (!layoutProvider.hasSeat(seatId)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown seat: " + seatId);
            }
        }

        TheatreShowEntity show = showRepository.findById(showId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Show not found"));

        if (bookedSeatRepository.existsByShowIdAndSeatIdIn(showId, seatIds)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "One or more seats are already booked");
        }

        String holdId = UUID.randomUUID().toString();
        boolean acquired = holdStore.tryHoldSeats(showId, seatIds, holdId, guestId, HOLD_TTL);
        if (!acquired) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "One or more seats are currently held");
        }

        int totalAmount = calculateServerPrice(show, seatIds);
        Instant now = Instant.now();
        Instant expiresAt = now.plus(HOLD_TTL);

        TheatreBookingEntity booking = TheatreBookingEntity.builder()
                .id(holdId)
                .showId(showId)
                .guestId(guestId)
                .status("PENDING")
                .totalAmount(totalAmount)
                .expiresAt(expiresAt)
                .createdAt(now)
                .build();
        bookingRepository.save(booking);

        return new BookingDto(
                booking.getId(),
                booking.getShowId(),
                booking.getStatus(),
                booking.getTotalAmount(),
                seatIds,
                booking.getExpiresAt().toString()
        );
    }

    @Transactional
    public BookingDto payHold(String holdId, String guestId, String idempotencyKey) {
        if (guestId == null || guestId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Missing guest identifier");
        }
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key header is required");
        }

        Optional<TheatreBookingEntity> existingByKey = bookingRepository.findByIdempotencyKey(idempotencyKey);
        if (existingByKey.isPresent()) {
            TheatreBookingEntity existing = existingByKey.get();
            if (!existing.getGuestId().equals(guestId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized for this booking");
            }
            List<String> bookedSeats = bookedSeatRepository.findByBookingId(existing.getId())
                    .stream().map(TheatreBookedSeatEntity::getSeatId).toList();
            return new BookingDto(
                    existing.getId(),
                    existing.getShowId(),
                    existing.getStatus(),
                    existing.getTotalAmount(),
                    bookedSeats,
                    existing.getExpiresAt().toString()
            );
        }

        TheatreBookingEntity booking = bookingRepository.findById(holdId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hold not found"));

        if (!booking.getGuestId().equals(guestId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized for this hold");
        }

        if ("CONFIRMED".equals(booking.getStatus())) {
            List<String> bookedSeats = bookedSeatRepository.findByBookingId(booking.getId())
                    .stream().map(TheatreBookedSeatEntity::getSeatId).toList();
            return new BookingDto(
                    booking.getId(),
                    booking.getShowId(),
                    booking.getStatus(),
                    booking.getTotalAmount(),
                    bookedSeats,
                    booking.getExpiresAt().toString()
            );
        }

        if (Instant.now().isAfter(booking.getExpiresAt())) {
            booking.setStatus("EXPIRED");
            bookingRepository.save(booking);
            throw new ResponseStatusException(HttpStatus.GONE, "Hold has expired");
        }

        TheatreHoldStore.HoldRecord hold = holdStore.getHold(holdId)
                .orElseThrow(() -> {
                    booking.setStatus("EXPIRED");
                    bookingRepository.save(booking);
                    return new ResponseStatusException(HttpStatus.GONE, "Hold has expired");
                });

        try {
            for (String seatId : hold.seatIds()) {
                bookedSeatRepository.save(TheatreBookedSeatEntity.builder()
                        .showId(booking.getShowId())
                        .seatId(seatId)
                        .bookingId(booking.getId())
                        .build());
            }
            bookedSeatRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            booking.setStatus("FAILED");
            bookingRepository.save(booking);
            holdStore.releaseHold(holdId, booking.getShowId(), hold.seatIds());
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Seat already booked by another user");
        }

        booking.setStatus("CONFIRMED");
        booking.setIdempotencyKey(idempotencyKey);
        bookingRepository.save(booking);
        holdStore.releaseHold(holdId, booking.getShowId(), hold.seatIds());

        return new BookingDto(
                booking.getId(),
                booking.getShowId(),
                booking.getStatus(),
                booking.getTotalAmount(),
                hold.seatIds(),
                booking.getExpiresAt().toString()
        );
    }

    public BookingDto getBooking(String bookingId, String guestId) {
        TheatreBookingEntity booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Booking not found"));

        if (guestId == null || !booking.getGuestId().equals(guestId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not authorized to view this booking");
        }

        List<String> seatIds = bookedSeatRepository.findByBookingId(booking.getId())
                .stream().map(TheatreBookedSeatEntity::getSeatId).toList();
        if (seatIds.isEmpty()) {
            seatIds = holdStore.getHold(booking.getId())
                    .map(TheatreHoldStore.HoldRecord::seatIds)
                    .orElse(List.of());
        }

        String status = booking.getStatus();
        if ("PENDING".equals(status) && Instant.now().isAfter(booking.getExpiresAt())) {
            status = "EXPIRED";
        }

        return new BookingDto(
                booking.getId(),
                booking.getShowId(),
                status,
                booking.getTotalAmount(),
                seatIds,
                booking.getExpiresAt().toString()
        );
    }

    private int calculateServerPrice(TheatreShowEntity show, List<String> seatIds) {
        int total = 0;
        for (String seatId : seatIds) {
            String cat = layoutProvider.getCategory(seatId);
            if ("VIP".equals(cat)) {
                total += show.getPriceVip();
            } else if ("PREMIUM".equals(cat)) {
                total += show.getPricePremium();
            } else {
                total += show.getPriceStandard();
            }
        }
        return total;
    }

    private ShowSummaryDto toShowSummary(TheatreShowEntity show) {
        return new ShowSummaryDto(
                show.getId(),
                show.getTitle(),
                show.getStartTime().toString(),
                show.getHallId(),
                Map.of(
                        "STANDARD", show.getPriceStandard(),
                        "PREMIUM", show.getPricePremium(),
                        "VIP", show.getPriceVip()
                )
        );
    }

    public record ShowSummaryDto(
            String id,
            String title,
            String startTime,
            String hallId,
            Map<String, Integer> priceByCategory
    ) {}

    public record ShowSeatsDto(
            ShowSummaryDto show,
            Object layout,
            Map<String, String> seatStatuses
    ) {}

    public record BookingDto(
            String id,
            String showId,
            String status,
            int totalAmount,
            List<String> seatIds,
            String expiresAt
    ) {}
}
