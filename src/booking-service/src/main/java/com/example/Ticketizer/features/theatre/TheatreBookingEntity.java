package com.example.Ticketizer.features.theatre;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "theatre_bookings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TheatreBookingEntity {
    @Id
    private String id;

    @Column(name = "show_id", nullable = false)
    private String showId;

    @Column(name = "guest_id", nullable = false)
    private String guestId;

    @Column(nullable = false)
    private String status; // PENDING, CONFIRMED, FAILED, EXPIRED

    @Column(name = "total_amount", nullable = false)
    private Integer totalAmount;

    @Column(name = "idempotency_key", unique = true)
    private String idempotencyKey;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
}
