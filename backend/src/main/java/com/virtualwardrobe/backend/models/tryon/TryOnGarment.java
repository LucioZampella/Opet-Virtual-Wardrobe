package com.virtualwardrobe.backend.models.tryon;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

// Copia de la prenda al momento de la prueba. Se guarda como copia (y no como relación con Clothe)
// para que el usuario pueda seguir borrando prendas aunque las haya probado.
@Embeddable
@Data
@NoArgsConstructor
@AllArgsConstructor
public class TryOnGarment {

    @Column(name = "clothes_id")
    private int clotheId;

    @Column(name = "name")
    private String name;

    @Column(name = "image_url", length = 1000)
    private String imageUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "category")
    private GarmentCategory category;
}
