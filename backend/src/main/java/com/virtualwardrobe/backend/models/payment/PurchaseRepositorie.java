package com.virtualwardrobe.backend.models.payment;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PurchaseRepositorie extends JpaRepository<Purchase, Long> {

    Optional<Purchase> findByExternalReference(String externalReference);

    // Bloquea la fila de la compra para procesar notificaciones concurrentes de a una.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Purchase p WHERE p.externalReference = :ref")
    Optional<Purchase> findByExternalReferenceForUpdate(@Param("ref") String externalReference);

    List<Purchase> findByListingIdAndStatusIn(int listingId, Collection<PurchaseStatus> statuses);

    List<Purchase> findByListingIdAndBuyerIdAndStatus(int listingId, int buyerId, PurchaseStatus status);

    boolean existsByListingIdAndStatusAndIdNot(int listingId, PurchaseStatus status, Long id);

    List<Purchase> findByBuyerIdOrderByCreatedAtDesc(int buyerId);

    List<Purchase> findBySellerIdOrderByCreatedAtDesc(int sellerId);
}
