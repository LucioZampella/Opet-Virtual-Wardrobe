package com.virtualwardrobe.backend.models.payment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentTransactionRepositorie extends JpaRepository<PaymentTransaction, Long> {

    Optional<PaymentTransaction> findByMpPaymentId(Long mpPaymentId);

    List<PaymentTransaction> findByPurchaseIdOrderByCreatedAtAsc(Long purchaseId);
}
