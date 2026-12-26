package com.example.Ticketizer.features.theatre;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(
    name = "theatre_booked_seats",
    uniqueConstraints = @UniqueConstraint(name = "uq_theatre_booked_seat", columnNames = {"show_id", "seat_id"})
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TheatreBookedSeatEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "show_id", nullable = false)
    private String showId;

    @Column(name = "seat_id", nullable = false)
    private String seatId;

    @Column(name = "booking_id", nullable = false)
    private String bookingId;
}
