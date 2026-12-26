package com.example.Ticketizer.features.theatre;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.Getter;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.util.*;

@Component
public class TheatreLayoutProvider {

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Getter
    private JsonNode rawLayout;

    private final Map<String, String> seatCategories = new LinkedHashMap<>();

    @PostConstruct
    public void init() throws IOException {
        ClassPathResource resource = new ClassPathResource("theatre/hallLayout.json");
        try (InputStream in = resource.getInputStream()) {
            rawLayout = objectMapper.readTree(in);
            JsonNode seatsNode = rawLayout.get("seats");
            if (seatsNode != null && seatsNode.isArray()) {
                for (JsonNode seat : seatsNode) {
                    String id = seat.get("id").asText();
                    String category = seat.get("category").asText();
                    if (seatCategories.containsKey(id)) {
                        throw new IllegalStateException("Duplicate seat id in hallLayout.json: " + id);
                    }
                    seatCategories.put(id, category);
                }
            }
        }
    }

    public boolean hasSeat(String seatId) {
        return seatCategories.containsKey(seatId);
    }

    public String getCategory(String seatId) {
        return seatCategories.get(seatId);
    }

    public Set<String> getAllSeatIds() {
        return Collections.unmodifiableSet(seatCategories.keySet());
    }
}
