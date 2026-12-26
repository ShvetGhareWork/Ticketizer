package com.example.Ticketizer.features.theatre;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface TheatreBookingRepository extends JpaRepository<TheatreBookingEntity, String> {
    Optional<TheatreBookingEntity> findByIdempotencyKey(String idempotencyKey);
}
