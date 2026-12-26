package com.example.Ticketizer.features.theatre;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TheatreShowRepository extends JpaRepository<TheatreShowEntity, String> {
}
