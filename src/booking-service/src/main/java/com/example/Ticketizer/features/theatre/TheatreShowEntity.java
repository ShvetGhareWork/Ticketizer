package com.example.Ticketizer.features.theatre;

import jakarta.persistence.*;
import lombok.*;

import java.time.OffsetDateTime;

@Entity
@Table(name = "theatre_shows")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TheatreShowEntity {
    @Id
    private String id;

    @Column(nullable = false)
    private String title;

    @Column(name = "start_time", nullable = false)
    private OffsetDateTime startTime;

    @Column(name = "hall_id", nullable = false)
    private String hallId;

    @Column(name = "price_standard", nullable = false)
    private Integer priceStandard;

    @Column(name = "price_premium", nullable = false)
    private Integer pricePremium;

    @Column(name = "price_vip", nullable = false)
    private Integer priceVip;
}
