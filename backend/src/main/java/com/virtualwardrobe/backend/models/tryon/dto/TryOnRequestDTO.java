package com.virtualwardrobe.backend.models.tryon.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

import java.util.List;

@Data
public class TryOnRequestDTO {

    @NotBlank(message = "Tenés que subir una foto tuya")
    private String personImageUrl;

    @NotEmpty(message = "Tenés que elegir al menos una prenda")
    private List<Integer> clotheIds;
}
