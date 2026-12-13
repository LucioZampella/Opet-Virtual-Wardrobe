package com.virtualwardrobe.backend.models.tryon;

import java.util.Set;

// Categorías que entiende el modelo de prueba virtual (OOTDiffusion).
// El valor "label" es exactamente el texto que espera el Space de Hugging Face.
public enum GarmentCategory {
    UPPER("Upper-body", Set.of(1, 5, 9, 10, 11, 12, 13, 14)), // remera, camisa, top, musculosa, buzo, campera, impermeable, saco
    LOWER("Lower-body", Set.of(6, 7, 19)),                    // pantalón, short, calzas
    DRESS("Dress", Set.of(2, 20, 28));                        // vestido, malla, traje

    private final String label;
    private final Set<Integer> typeIds;

    GarmentCategory(String label, Set<Integer> typeIds) {
        this.label = label;
        this.typeIds = typeIds;
    }

    public String getLabel() {
        return label;
    }

    // Devuelve null si el tipo de prenda no se puede probar (calzado, accesorios, etc.)
    public static GarmentCategory fromTypeId(int typeId) {
        for (GarmentCategory c : values()) {
            if (c.typeIds.contains(typeId)) return c;
        }
        return null;
    }
}
