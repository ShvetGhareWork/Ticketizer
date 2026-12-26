package com.example.Ticketizer.features.theatre;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/theatre")
@RequiredArgsConstructor
public class TheatreController {

    private final TheatreBookingService bookingService;

    @GetMapping("/shows")
    public ResponseEntity<List<TheatreBookingService.ShowSummaryDto>> listShows() {
        return ResponseEntity.ok(bookingService.listShows());
    }

    @GetMapping("/shows/{id}/seats")
    public ResponseEntity<TheatreBookingService.ShowSeatsDto> getShowSeats(@PathVariable String id) {
        return ResponseEntity.ok(bookingService.getShowSeats(id));
    }

    @PostMapping("/shows/{id}/holds")
    public ResponseEntity<TheatreBookingService.BookingDto> createHold(
            @PathVariable String id,
            @RequestHeader("X-Guest-Id") String guestId,
            @RequestBody HoldRequest request) {
        return ResponseEntity.ok(bookingService.createHold(id, guestId, request.seatIds()));
    }

    @PostMapping("/bookings/{holdId}/pay")
    public ResponseEntity<TheatreBookingService.BookingDto> payHold(
            @PathVariable String holdId,
            @RequestHeader("X-Guest-Id") String guestId,
            @RequestHeader("Idempotency-Key") String idempotencyKey) {
        return ResponseEntity.ok(bookingService.payHold(holdId, guestId, idempotencyKey));
    }

    @GetMapping("/bookings/{id}")
    public ResponseEntity<TheatreBookingService.BookingDto> getBooking(
            @PathVariable String id,
            @RequestHeader("X-Guest-Id") String guestId) {
        return ResponseEntity.ok(bookingService.getBooking(id, guestId));
    }

    public record HoldRequest(List<String> seatIds) {}
}
