package com.virtualwardrobe.backend.models.clothe.clotheDTO;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.*;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
public class ClotheDTO {


    @NotBlank(message = "Debe ingresar un nombre")
    @Size(max = 100, message = "El nombre no puede superar los 100 caracteres")
    private String name;

    @NotNull(message = "Debe ingresar un tipo")
    @Min(value = 1, message = "Debe ingresar un tipo")
    private Integer typeId;

    @NotNull(message = "El material no puede estar vacío")
    @Min(value = 1, message = "Debe ingresar un material")
    private Integer materialId;

    @NotEmpty(message = "Debe elegir por lo menos  un color ")
    private List<Long> colorIds;

    @NotNull(message = "El talle no puede estar vacío")
    @Min(value = 1, message = "Debe ingresar un talle")
    private Integer sizeId;

    @NotNull(message = "El fit no puede estar vacío")
    @Min(value = 1, message = "Debe ingresar un fit")
    private Integer fitId;

    // Foto principal. Opcional si se envia la lista "images".
    private String image_url;

    // Todas las fotos de la prenda (la primera es la portada).
    @Size(max = 10, message = "Una prenda puede tener como maximo 10 fotos")
    private List<String> images;

    @Min(value = 1, message = "El nivel de preferencia debe ser al menos 1")
    @Max(value = 100, message = "El nivel de preferencia no puede superar 100")
    private int preferenceLevel;

    @JsonIgnore
    @AssertTrue(message = "Debe tener al menos una foto")
    public boolean isTieneFoto() {
        return (image_url != null && !image_url.isBlank())
                || (images != null && images.stream().anyMatch(i -> i != null && !i.isBlank()));
    }

    // Devuelve la lista final de fotos: usa "images" si vino, si no, la image_url sola.
    public List<String> resolverImagenes() {
        java.util.List<String> result = new java.util.ArrayList<>();
        if (images != null) {
            images.stream().filter(i -> i != null && !i.isBlank()).forEach(result::add);
        }
        if (result.isEmpty() && image_url != null && !image_url.isBlank()) {
            result.add(image_url);
        }
        return result;
    }
}