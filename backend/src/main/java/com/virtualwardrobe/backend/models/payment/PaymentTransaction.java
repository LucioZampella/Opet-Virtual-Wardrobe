package com.virtualwardrobe.backend.models.payment;

import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

// Registro de cada pago de Mercado Pago recibido para una compra (uno por payment id).
// Se actualiza cada vez que llega una notificación con un estado nuevo.
@Entity
@Table(name = "payment_transactions", indexes = {
        @Index(name = "idx_payment_tx_purchase", columnList = "purchase_id")
})
@Data
@NoArgsConstructor
public class PaymentTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "transaction_id")
    private Long id;

    @Column(name = "purchase_id", nullable = false)
    private Long purchaseId;

    // Unique: evita registrar dos veces el mismo pago aunque el webhook llegue repetido.
    @Column(name = "mp_payment_id", nullable = false, unique = true)
    private Long mpPaymentId;

    // Status tal cual lo informa Mercado Pago (approved, pending, in_process, rejected, ...)
    @Column(name = "mp_status", length = 30)
    private String mpStatus;

    @Column(name = "mp_status_detail")
    private String mpStatusDetail;

    @Column(name = "amount", precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "currency", length = 3)
    private String currency;

    @Column(name = "payment_method_id")
    private String paymentMethodId;

    @Column(name = "payment_type_id")
    private String paymentTypeId;

    @Column(name = "mp_date_created")
    private String mpDateCreated;

    @Column(name = "mp_date_approved")
    private String mpDateApproved;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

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
