package com.virtualwardrobe.backend.models.store.storeListing.storeListingDTO;

import com.virtualwardrobe.backend.models.store.storeListing.StoreStatus;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class StoreListingDTO {

    @NotNull(message = "Debe elegir una prenda para vender")
    private int clothesId;

    @NotNull(message = "Debe asignar un precio")
    @Min(value = 1, message = "Debe ingresar un precio")
    @Max(10000000)
    private double price;

    @NotBlank(message = "Debe describir su producto")
    private String description;

    @DecimalMin(value = "-90.0", message = "Latitud inválida")
    @DecimalMax(value = "90.0", message = "Latitud inválida")
    private Double latitude;

    @DecimalMin(value = "-180.0", message = "Longitud inválida")
    @DecimalMax(value = "180.0", message = "Longitud inválida")
    private Double longitude;

}
