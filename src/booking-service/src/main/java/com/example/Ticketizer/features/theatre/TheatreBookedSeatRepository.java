package com.example.Ticketizer.features.theatre;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TheatreBookedSeatRepository extends JpaRepository<TheatreBookedSeatEntity, Long> {
    List<TheatreBookedSeatEntity> findByShowId(String showId);
    List<TheatreBookedSeatEntity> findByBookingId(String bookingId);
    boolean existsByShowIdAndSeatIdIn(String showId, List<String> seatIds);
}
