package com.virtualwardrobe.backend.models.payment;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

// Una intención de compra de una publicación de la tienda por parte de un comprador.
// Puede tener varios intentos de pago (PaymentTransaction) asociados.
@Entity
@Table(name = "purchases", indexes = {
        @Index(name = "idx_purchase_listing", columnList = "listing_id"),
        @Index(name = "idx_purchase_buyer", columnList = "buyer_id"),
        @Index(name = "idx_purchase_seller", columnList = "seller_id")
})
@Data
@NoArgsConstructor
public class Purchase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "purchase_id")
    private Long id;

    // Referencia que viaja a Mercado Pago y vuelve en cada pago/webhook.
    @Column(name = "external_reference", nullable = false, unique = true, length = 64)
    private String externalReference;

    @Column(name = "listing_id", nullable = false)
    private int listingId;

    @Column(name = "buyer_id", nullable = false)
    private int buyerId;

    @Column(name = "seller_id", nullable = false)
    private int sellerId;

    @Column(name = "clothe_name")
    private String clotheName;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "currency", nullable = false, length = 3)
    private String currency;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private PurchaseStatus status;

    @Column(name = "preference_id")
    private String preferenceId;

    @Column(name = "checkout_url", length = 1000)
    private String checkoutUrl;

    // Pago de Mercado Pago que determinó el estado actual de la compra.
    @Column(name = "mp_payment_id")
    private Long mpPaymentId;

    @Column(name = "status_detail")
    private String statusDetail;

    @Column(name = "note", length = 500)
    private String note;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }
}
