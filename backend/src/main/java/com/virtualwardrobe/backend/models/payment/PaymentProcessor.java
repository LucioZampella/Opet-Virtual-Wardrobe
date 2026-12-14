package com.virtualwardrobe.backend.models.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.virtualwardrobe.backend.exceptions.PaymentException.PaymentException;
import com.virtualwardrobe.backend.models.notification.facade.NotificationFacade;
import com.virtualwardrobe.backend.models.store.storeListing.StoreListing;
import com.virtualwardrobe.backend.models.store.storeListing.StoreListingRepositorie;
import com.virtualwardrobe.backend.models.store.storeListing.StoreStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

// Toda la lógica que toca la base en el flujo de compra. Cada método es una transacción corta:
// las llamadas HTTP a Mercado Pago se hacen afuera (en PaymentService) para no mantener locks abiertos.
@Component
public class PaymentProcessor {

    private static final Logger log = LoggerFactory.getLogger(PaymentProcessor.class);

    // Estados en los que la compra todavía puede cambiar por un pago nuevo.
    private static final Set<PurchaseStatus> OPEN = EnumSet.of(
            PurchaseStatus.CREATED, PurchaseStatus.PENDING, PurchaseStatus.REJECTED, PurchaseStatus.CANCELLED);

    private final PurchaseRepositorie purchaseRepo;
    private final PaymentTransactionRepositorie txRepo;
    private final StoreListingRepositorie listingRepo;
    private final NotificationFacade notificationFacade;

    public PaymentProcessor(PurchaseRepositorie purchaseRepo, PaymentTransactionRepositorie txRepo,
                            StoreListingRepositorie listingRepo, NotificationFacade notificationFacade) {
        this.purchaseRepo = purchaseRepo;
        this.txRepo = txRepo;
        this.listingRepo = listingRepo;
        this.notificationFacade = notificationFacade;
    }

    public record CheckoutReservation(Purchase purchase, boolean reused, StoreListing listing) {}

    /** Resultado de aplicar un pago: la compra actualizada y, si corresponde, un pago que hay que devolver. */
    public record ProcessResult(Purchase purchase, Long paymentIdToRefund) {
        static ProcessResult of(Purchase p) { return new ProcessResult(p, null); }
        static ProcessResult refund(Purchase p, long paymentId) { return new ProcessResult(p, paymentId); }
    }

    // ------------------------------------------------------------------ checkout

    @Transactional
    public CheckoutReservation reserveCheckout(int listingId, int buyerId, String currency, int expirationMinutes) {
        // Serializa los checkouts de la misma prenda (evita compras duplicadas por doble click).
        listingRepo.lockById(listingId)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "Publicación no encontrada"));
        StoreListing listing = listingRepo.findByListingId(listingId)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "Publicación no encontrada"));

        if (listing.getSellerId() == buyerId) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "No podés comprar tu propia publicación");
        }
        if (listing.getStatus() != StoreStatus.ACTIVE) {
            throw new PaymentException(HttpStatus.CONFLICT, "Esta prenda ya no está disponible");
        }

        List<Purchase> blocking = purchaseRepo.findByListingIdAndStatusIn(listingId,
                EnumSet.of(PurchaseStatus.APPROVED, PurchaseStatus.PENDING));
        for (Purchase other : blocking) {
            if (other.getStatus() == PurchaseStatus.APPROVED) {
                throw new PaymentException(HttpStatus.CONFLICT, "Esta prenda ya fue vendida");
            }
            if (other.getBuyerId() == buyerId) {
                throw new PaymentException(HttpStatus.CONFLICT,
                        "Ya tenés un pago pendiente de acreditación para esta prenda");
            }
            throw new PaymentException(HttpStatus.CONFLICT,
                    "Esta prenda está reservada por un pago pendiente de otro comprador");
        }

        BigDecimal amount = BigDecimal.valueOf(listing.getPrice()).setScale(2, RoundingMode.HALF_UP);
        LocalDateTime now = LocalDateTime.now();

        // Reutiliza un checkout propio todavía vigente en lugar de crear otro.
        for (Purchase mine : purchaseRepo.findByListingIdAndBuyerIdAndStatus(listingId, buyerId, PurchaseStatus.CREATED)) {
            boolean vigente = mine.getCreatedAt().isAfter(now.minusMinutes(Math.max(1, expirationMinutes - 5)));
            if (mine.getPreferenceId() == null && mine.getCreatedAt().isAfter(now.minusSeconds(30))) {
                throw new PaymentException(HttpStatus.CONFLICT, "Ya se está generando el checkout, esperá unos segundos");
            }
            if (mine.getPreferenceId() != null && vigente && mine.getAmount().compareTo(amount) == 0) {
                return new CheckoutReservation(mine, true, listing);
            }
            mine.setStatus(PurchaseStatus.CANCELLED);
            mine.setNote("Checkout vencido o reemplazado por uno nuevo");
            purchaseRepo.save(mine);
        }

        Purchase p = new Purchase();
        p.setExternalReference(UUID.randomUUID().toString());
        p.setListingId(listingId);
        p.setBuyerId(buyerId);
        p.setSellerId(listing.getSellerId());
        p.setClotheName(listing.getClothe() != null ? listing.getClothe().getName() : "Prenda");
        p.setAmount(amount);
        p.setCurrency(currency);
        p.setStatus(PurchaseStatus.CREATED);
        return new CheckoutReservation(purchaseRepo.save(p), false, listing);
    }

    @Transactional
    public Purchase attachPreference(Long purchaseId, String preferenceId, String checkoutUrl) {
        Purchase p = purchaseRepo.findById(purchaseId).orElseThrow();
        p.setPreferenceId(preferenceId);
        p.setCheckoutUrl(checkoutUrl);
        return purchaseRepo.save(p);
    }

    @Transactional
    public void markCheckoutFailed(Long purchaseId) {
        purchaseRepo.findById(purchaseId).ifPresent(p -> {
            p.setStatus(PurchaseStatus.CANCELLED);
            p.setNote("No se pudo generar el checkout en Mercado Pago");
            purchaseRepo.save(p);
        });
    }

    /** El comprador volvió sin pagar: si la compra sigue sin pagos, se cancela. */
    @Transactional
    public Purchase cancelIfUnpaid(String externalReference) {
        Purchase p = purchaseRepo.findByExternalReferenceForUpdate(externalReference)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "Compra no encontrada"));
        if (p.getStatus() == PurchaseStatus.CREATED) {
            p.setStatus(PurchaseStatus.CANCELLED);
            p.setNote("El comprador canceló el pago");
            purchaseRepo.save(p);
        }
        return p;
    }

    // ------------------------------------------------------------------ pagos

    /**
     * Aplica el estado real de un pago (tal cual lo devolvió la API de Mercado Pago) a la compra.
     * Es idempotente: procesar varias veces el mismo pago con el mismo estado no cambia nada,
     * y nunca se vende dos veces la misma prenda.
     */
    @Transactional
    public ProcessResult applyPayment(JsonNode payment) {
        String ref = text(payment, "external_reference");
        long paymentId = payment.path("id").asLong(0);
        if (ref == null || paymentId == 0) {
            log.warn("Pago sin external_reference o id, se ignora: {}", paymentId);
            return ProcessResult.of(null);
        }
        Purchase p = purchaseRepo.findByExternalReferenceForUpdate(ref).orElse(null);
        if (p == null) {
            log.warn("Pago {} con external_reference desconocida {}, se ignora", paymentId, ref);
            return ProcessResult.of(null);
        }

        String mpStatus = text(payment, "status");
        String detail = text(payment, "status_detail");
        BigDecimal paidAmount = payment.hasNonNull("transaction_amount")
                ? payment.get("transaction_amount").decimalValue() : null;
        String paidCurrency = text(payment, "currency_id");

        recordTransaction(p.getId(), paymentId, payment, mpStatus, detail, paidAmount, paidCurrency);

        PurchaseStatus mapped = map(mpStatus);
        if (mapped == null) {
            log.warn("Status de Mercado Pago desconocido '{}' para pago {}", mpStatus, paymentId);
            return ProcessResult.of(p);
        }

        PurchaseStatus previous = p.getStatus();
        boolean isCurrent = p.getMpPaymentId() != null && p.getMpPaymentId() == paymentId;

        // La compra ya quedó resuelta por OTRO pago: no se pisa. Si este también se aprobó, es un cobro doble.
        if (!OPEN.contains(previous) && !isCurrent) {
            if (mapped == PurchaseStatus.APPROVED) {
                log.warn("Pago duplicado {} para compra {} ya resuelta, se devuelve", paymentId, ref);
                return ProcessResult.refund(p, paymentId);
            }
            return ProcessResult.of(p);
        }

        switch (mapped) {
            case APPROVED -> {
                if (previous == PurchaseStatus.APPROVED) return ProcessResult.of(p); // ya procesado
                if (previous == PurchaseStatus.REFUND_PENDING) return ProcessResult.refund(p, paymentId); // reintento
                if (previous == PurchaseStatus.REFUNDED) return ProcessResult.of(p);
                return approve(p, paymentId, detail, paidAmount, paidCurrency);
            }
            case PENDING -> {
                if (OPEN.contains(previous)) {
                    setState(p, PurchaseStatus.PENDING, paymentId, detail);
                }
            }
            case REJECTED, CANCELLED -> {
                // Un rechazo viejo no pisa un pago pendiente más nuevo.
                boolean stale = previous == PurchaseStatus.PENDING && !isCurrent;
                if (OPEN.contains(previous) && !stale) {
                    setState(p, mapped, paymentId, detail);
                }
            }
            case REFUNDED -> {
                if (previous == PurchaseStatus.APPROVED && isCurrent) {
                    setState(p, PurchaseStatus.REFUNDED, paymentId, detail);
                    p.setNote("El pago fue devuelto o desconocido");
                    releaseListingIfSoldBy(p);
                    afterCommit(() -> {
                        notify(p.getSellerId(), p.getBuyerId(), "PURCHASE_REFUNDED",
                                "Se devolvió el pago de \"" + p.getClotheName() + "\"");
                        notify(p.getBuyerId(), p.getSellerId(), "SALE_REFUNDED",
                                "Se devolvió el pago de tu venta \"" + p.getClotheName() + "\". La publicación vuelve a estar activa");
                    });
                } else if (previous == PurchaseStatus.REFUND_PENDING && isCurrent) {
                    setState(p, PurchaseStatus.REFUNDED, paymentId, detail);
                } else if (OPEN.contains(previous) && (isCurrent || previous != PurchaseStatus.PENDING)) {
                    setState(p, PurchaseStatus.REFUNDED, paymentId, detail);
                }
            }
            default -> { }
        }
        return ProcessResult.of(purchaseRepo.save(p));
    }

    private ProcessResult approve(Purchase p, long paymentId, String detail, BigDecimal paidAmount, String paidCurrency) {
        if (paidAmount == null || paidAmount.compareTo(p.getAmount()) < 0
                || paidCurrency == null || !paidCurrency.equalsIgnoreCase(p.getCurrency())) {
            return conflict(p, paymentId, detail, "El monto pagado no coincide con el precio de la publicación");
        }

        // Lock de la publicación: solo un pago aprobado puede marcarla como vendida.
        if (listingRepo.lockById(p.getListingId()).isEmpty()) {
            return conflict(p, paymentId, detail, "La publicación ya no existe");
        }
        if (purchaseRepo.existsByListingIdAndStatusAndIdNot(p.getListingId(), PurchaseStatus.APPROVED, p.getId())) {
            return conflict(p, paymentId, detail, "La prenda ya fue vendida a otro comprador");
        }

        StoreListing listing = listingRepo.findByListingId(p.getListingId()).orElseThrow();
        listing.setStatus(StoreStatus.SOLD);
        listingRepo.save(listing);

        setState(p, PurchaseStatus.APPROVED, paymentId, detail);
        p.setApprovedAt(LocalDateTime.now());
        p.setNote(null);
        purchaseRepo.save(p);

        // Los checkouts de otros compradores que no llegaron a pagar ya no sirven.
        for (Purchase other : purchaseRepo.findByListingIdAndStatusIn(p.getListingId(), EnumSet.of(PurchaseStatus.CREATED))) {
            other.setStatus(PurchaseStatus.CANCELLED);
            other.setNote("La prenda fue vendida a otro comprador");
            purchaseRepo.save(other);
        }

        afterCommit(() -> {
            notify(p.getSellerId(), p.getBuyerId(), "PURCHASE_APPROVED",
                    "Tu compra de \"" + p.getClotheName() + "\" fue aprobada");
            notify(p.getBuyerId(), p.getSellerId(), "SALE_APPROVED",
                    "¡Vendiste \"" + p.getClotheName() + "\"! El pago fue acreditado");
        });
        return ProcessResult.of(p);
    }

    /** Pago aprobado que no se puede aceptar: se marca para devolver. */
    private ProcessResult conflict(Purchase p, long paymentId, String detail, String reason) {
        log.warn("Compra {} / pago {}: {}. Se devolverá el dinero", p.getExternalReference(), paymentId, reason);
        setState(p, PurchaseStatus.REFUND_PENDING, paymentId, detail);
        p.setNote(reason + ". Se devolverá el dinero");
        purchaseRepo.save(p);
        afterCommit(() -> notify(p.getSellerId(), p.getBuyerId(), "PURCHASE_REFUND",
                "No pudimos completar tu compra de \"" + p.getClotheName() + "\": " + reason
                        + ". Te devolvemos el dinero"));
        return ProcessResult.refund(p, paymentId);
    }

    @Transactional
    public void markRefunded(String externalReference, long paymentId) {
        purchaseRepo.findByExternalReferenceForUpdate(externalReference).ifPresent(p -> {
            if (p.getStatus() == PurchaseStatus.REFUND_PENDING
                    && p.getMpPaymentId() != null && p.getMpPaymentId() == paymentId) {
                p.setStatus(PurchaseStatus.REFUNDED);
                purchaseRepo.save(p);
            }
        });
    }

    // ------------------------------------------------------------------ helpers

    private void recordTransaction(Long purchaseId, long paymentId, JsonNode payment, String mpStatus,
                                   String detail, BigDecimal amount, String currency) {
        PaymentTransaction tx = txRepo.findByMpPaymentId(paymentId).orElseGet(PaymentTransaction::new);
        tx.setPurchaseId(purchaseId);
        tx.setMpPaymentId(paymentId);
        tx.setMpStatus(mpStatus);
        tx.setMpStatusDetail(detail);
        tx.setAmount(amount);
        tx.setCurrency(currency);
        tx.setPaymentMethodId(text(payment, "payment_method_id"));
        tx.setPaymentTypeId(text(payment, "payment_type_id"));
        tx.setMpDateCreated(text(payment, "date_created"));
        tx.setMpDateApproved(text(payment, "date_approved"));
        txRepo.save(tx);
    }

    private void releaseListingIfSoldBy(Purchase p) {
        if (listingRepo.lockById(p.getListingId()).isEmpty()) return;
        if (purchaseRepo.existsByListingIdAndStatusAndIdNot(p.getListingId(), PurchaseStatus.APPROVED, p.getId())) return;
        listingRepo.findByListingId(p.getListingId()).ifPresent(l -> {
            if (l.getStatus() == StoreStatus.SOLD) {
                l.setStatus(StoreStatus.ACTIVE);
                listingRepo.save(l);
            }
        });
    }

    private static void setState(Purchase p, PurchaseStatus status, long paymentId, String detail) {
        p.setStatus(status);
        p.setMpPaymentId(paymentId);
        p.setStatusDetail(detail);
    }

    /** Traduce el status de Mercado Pago al estado de la compra. */
    static PurchaseStatus map(String mpStatus) {
        if (mpStatus == null) return null;
        return switch (mpStatus) {
            case "approved", "in_mediation" -> PurchaseStatus.APPROVED;
            case "pending", "in_process", "authorized" -> PurchaseStatus.PENDING;
            case "rejected" -> PurchaseStatus.REJECTED;
            case "cancelled" -> PurchaseStatus.CANCELLED;
            case "refunded", "charged_back" -> PurchaseStatus.REFUNDED;
            default -> null;
        };
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.get(field);
        return v == null || v.isNull() || v.asText().isBlank() ? null : v.asText();
    }

    private void notify(int actorId, int receiverId, String type, String message) {
        try {
            notificationFacade.notificate(actorId, receiverId, type, message);
        } catch (Exception e) {
            log.warn("No se pudo enviar la notificación {} a {}: {}", type, receiverId, e.getMessage());
        }
    }

    private static void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }
}
