package com.virtualwardrobe.backend.models.tryon.dto;

import com.virtualwardrobe.backend.models.tryon.TryOn;
import com.virtualwardrobe.backend.models.tryon.TryOnGarment;
import com.virtualwardrobe.backend.models.tryon.TryOnStatus;

import java.time.LocalDateTime;
import java.util.List;

public record TryOnResponseDTO(
        int id,
        TryOnStatus status,
        String personImageUrl,
        String resultImageUrl,
        String errorMessage,
        int completedSteps,
        int totalSteps,
        LocalDateTime createdAt,
        List<TryOnGarment> garments
) {
    public static TryOnResponseDTO from(TryOn t) {
        return new TryOnResponseDTO(
                t.getId(),
                t.getStatus(),
                t.getPersonImageUrl(),
                t.getResultImageUrl(),
                t.getErrorMessage(),
                t.getCompletedSteps(),
                t.getGarments().size(),
                t.getCreatedAt(),
                List.copyOf(t.getGarments())
        );
    }
}
