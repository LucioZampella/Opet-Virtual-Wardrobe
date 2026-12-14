package com.virtualwardrobe.backend.models.payment.dto;

import com.virtualwardrobe.backend.models.payment.Purchase;
import com.virtualwardrobe.backend.models.payment.PurchaseStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PurchaseResponseDTO(
        Long purchaseId,
        String externalReference,
        int listingId,
        int buyerId,
        int sellerId,
        String clotheName,
        BigDecimal amount,
        String currency,
        PurchaseStatus status,
        String statusDetail,
        Long paymentId,
        String note,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        LocalDateTime approvedAt
) {
    public static PurchaseResponseDTO from(Purchase p) {
        return new PurchaseResponseDTO(
                p.getId(), p.getExternalReference(), p.getListingId(), p.getBuyerId(), p.getSellerId(),
                p.getClotheName(), p.getAmount(), p.getCurrency(), p.getStatus(), p.getStatusDetail(),
                p.getMpPaymentId(), p.getNote(), p.getCreatedAt(), p.getUpdatedAt(), p.getApprovedAt());
    }
}
