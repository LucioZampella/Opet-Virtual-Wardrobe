package com.virtualwardrobe.backend.models.payment.dto;

// Lo que necesita el front para redirigir al checkout de Mercado Pago.
public record CheckoutResponseDTO(
        Long purchaseId,
        String externalReference,
        String preferenceId,
        String checkoutUrl
) {}
