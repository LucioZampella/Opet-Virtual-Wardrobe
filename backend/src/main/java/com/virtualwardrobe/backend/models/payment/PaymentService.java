package com.virtualwardrobe.backend.models.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.virtualwardrobe.backend.exceptions.PaymentException.PaymentException;
import com.virtualwardrobe.backend.models.clothe.Clothe;
import com.virtualwardrobe.backend.models.payment.dto.CheckoutResponseDTO;
import com.virtualwardrobe.backend.models.payment.dto.PurchaseResponseDTO;
import com.virtualwardrobe.backend.models.store.storeListing.StoreListing;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

// Orquesta el flujo de compra: habla con Mercado Pago (HTTP) y delega en PaymentProcessor
// todo lo que toca la base de datos.
@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final DateTimeFormatter MP_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSSXXX");

    private final MercadoPagoClient mp;
    private final PaymentProcessor processor;
    private final PurchaseRepositorie purchaseRepo;

    private final String frontendUrl;
    private final String notificationUrl;
    private final String webhookSecret;
    private final String currency;
    private final boolean useSandbox;
    private final int expirationMinutes;

    public PaymentService(MercadoPagoClient mp, PaymentProcessor processor, PurchaseRepositorie purchaseRepo,
                          @Value("${mercadopago.frontend-url:http://localhost:5173}") String frontendUrl,
                          @Value("${mercadopago.notification-url:}") String notificationUrl,
                          @Value("${mercadopago.webhook-secret:}") String webhookSecret,
                          @Value("${mercadopago.currency:ARS}") String currency,
                          @Value("${mercadopago.use-sandbox:false}") boolean useSandbox,
                          @Value("${mercadopago.checkout-expiration-minutes:60}") int expirationMinutes) {
        this.mp = mp;
        this.processor = processor;
        this.purchaseRepo = purchaseRepo;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
        this.notificationUrl = notificationUrl;
        this.webhookSecret = webhookSecret;
        this.currency = currency;
        this.useSandbox = useSandbox;
        this.expirationMinutes = expirationMinutes;
    }

    // ------------------------------------------------------------------ checkout

    public CheckoutResponseDTO startCheckout(int listingId, int buyerId) {
        PaymentProcessor.CheckoutReservation res =
                processor.reserveCheckout(listingId, buyerId, currency, expirationMinutes);
        Purchase p = res.purchase();
        if (res.reused()) {
            return new CheckoutResponseDTO(p.getId(), p.getExternalReference(), p.getPreferenceId(), p.getCheckoutUrl());
        }

        try {
            JsonNode pref = mp.createPreference(buildPreference(p, res.listing()), p.getExternalReference());
            String checkoutUrl = useSandbox && pref.hasNonNull("sandbox_init_point")
                    ? pref.get("sandbox_init_point").asText()
                    : pref.path("init_point").asText();
            p = processor.attachPreference(p.getId(), pref.path("id").asText(), checkoutUrl);
            return new CheckoutResponseDTO(p.getId(), p.getExternalReference(), p.getPreferenceId(), p.getCheckoutUrl());
        } catch (RuntimeException e) {
            processor.markCheckoutFailed(p.getId());
            throw e;
        }
    }

    private Map<String, Object> buildPreference(Purchase p, StoreListing listing) {
        Clothe clothe = listing.getClothe();

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", "listing-" + listing.getListingId());
        item.put("title", p.getClotheName());
        if (listing.getDescription() != null) {
            String d = listing.getDescription();
            item.put("description", d.length() > 250 ? d.substring(0, 250) : d);
        }
        // Solo URLs públicas: las fotos pueden venir como data-URL (base64) y Mercado Pago las rechaza.
        if (clothe != null && clothe.getImage_url() != null && clothe.getImage_url().startsWith("http")) {
            item.put("picture_url", clothe.getImage_url());
        }
        item.put("category_id", "fashion");
        item.put("quantity", 1);
        item.put("currency_id", p.getCurrency());
        item.put("unit_price", p.getAmount());

        String returnUrl = frontendUrl + "/store/purchase/result";
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("items", List.of(item));
        body.put("external_reference", p.getExternalReference());
        body.put("back_urls", Map.of("success", returnUrl, "failure", returnUrl, "pending", returnUrl));
        // Mercado Pago solo acepta auto_return con URLs https (no funciona con localhost).
        if (frontendUrl.startsWith("https://")) {
            body.put("auto_return", "approved");
        }
        if (notificationUrl != null && !notificationUrl.isBlank()) {
            body.put("notification_url", notificationUrl);
        }
        body.put("statement_descriptor", "OPET");
        body.put("expires", true);
        OffsetDateTime now = OffsetDateTime.now();
        body.put("expiration_date_from", now.minusMinutes(1).format(MP_DATE));
        body.put("expiration_date_to", now.plusMinutes(expirationMinutes).format(MP_DATE));
        body.put("metadata", Map.of(
                "purchase_id", p.getId(),
                "listing_id", p.getListingId(),
                "buyer_id", p.getBuyerId()));
        return body;
    }

    // ------------------------------------------------------------------ webhook

    /** Procesa una notificación de pago: consulta el estado real en Mercado Pago y lo aplica. */
    public void handlePaymentNotification(long paymentId) {
        JsonNode payment = mp.getPayment(paymentId);
        apply(payment);
    }

    private PaymentProcessor.ProcessResult apply(JsonNode payment) {
        PaymentProcessor.ProcessResult result = processor.applyPayment(payment);
        if (result.paymentIdToRefund() != null) {
            refund(result.purchase().getExternalReference(), result.paymentIdToRefund());
        }
        return result;
    }

    private void refund(String externalReference, long paymentId) {
        try {
            mp.refundPayment(paymentId);
            processor.markRefunded(externalReference, paymentId);
            log.info("Pago {} devuelto (compra {})", paymentId, externalReference);
        } catch (Exception e) {
            // Queda en REFUND_PENDING: se reintenta con el próximo webhook o consulta de la compra.
            log.error("No se pudo devolver el pago {} (compra {}): {}", paymentId, externalReference, e.getMessage());
        }
    }

    /**
     * Valida la firma x-signature que envía Mercado Pago. Si no hay secreto configurado no se valida
     * (igual es seguro: el estado siempre se consulta a la API, nunca se toma del body del webhook).
     */
    public boolean isValidSignature(String xSignature, String xRequestId, String dataId) {
        if (webhookSecret == null || webhookSecret.isBlank()) return true;
        if (xSignature == null) return false;

        String ts = null, v1 = null;
        for (String part : xSignature.split(",")) {
            String[] kv = part.split("=", 2);
            if (kv.length != 2) continue;
            if (kv[0].trim().equals("ts")) ts = kv[1].trim();
            if (kv[0].trim().equals("v1")) v1 = kv[1].trim();
        }
        if (ts == null || v1 == null) return false;

        StringBuilder manifest = new StringBuilder();
        if (dataId != null && !dataId.isBlank()) {
            String id = dataId.matches("[A-Za-z0-9]+") ? dataId.toLowerCase() : dataId;
            manifest.append("id:").append(id).append(';');
        }
        if (xRequestId != null && !xRequestId.isBlank()) {
            manifest.append("request-id:").append(xRequestId).append(';');
        }
        manifest.append("ts:").append(ts).append(';');

        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String expected = HexFormat.of().formatHex(mac.doFinal(manifest.toString().getBytes(StandardCharsets.UTF_8)));
            return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), v1.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            log.error("Error validando firma del webhook", e);
            return false;
        }
    }

    // ------------------------------------------------------------------ consultas del comprador/vendedor

    /**
     * Devuelve la compra sincronizada con Mercado Pago. Se usa al volver del checkout:
     * los parámetros de la URL de retorno NO se toman como verdad, se consulta la API.
     */
    public PurchaseResponseDTO getAndSync(String externalReference, int userId, Long paymentId) {
        Purchase p = findForParticipant(externalReference, userId);

        if (paymentId != null) {
            JsonNode payment = mp.getPayment(paymentId);
            if (!externalReference.equals(payment.path("external_reference").asText())) {
                throw new PaymentException(HttpStatus.BAD_REQUEST, "El pago no corresponde a esta compra");
            }
            apply(payment);
        } else if (needsSync(p)) {
            syncFromSearch(externalReference);
        }
        return PurchaseResponseDTO.from(purchaseRepo.findByExternalReference(externalReference).orElseThrow());
    }

    /** El comprador volvió del checkout sin pagar. */
    public PurchaseResponseDTO cancel(String externalReference, int userId) {
        Purchase p = findForParticipant(externalReference, userId);
        if (p.getBuyerId() != userId) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "Solo el comprador puede cancelar la compra");
        }
        // Antes de cancelar se confirma que realmente no haya un pago en Mercado Pago.
        syncFromSearch(externalReference);
        return PurchaseResponseDTO.from(processor.cancelIfUnpaid(externalReference));
    }

    public List<PurchaseResponseDTO> myPurchases(int buyerId) {
        return purchaseRepo.findByBuyerIdOrderByCreatedAtDesc(buyerId).stream().map(PurchaseResponseDTO::from).toList();
    }

    public List<PurchaseResponseDTO> mySales(int sellerId) {
        return purchaseRepo.findBySellerIdOrderByCreatedAtDesc(sellerId).stream()
                .filter(p -> p.getStatus() != PurchaseStatus.CREATED && p.getStatus() != PurchaseStatus.CANCELLED)
                .map(PurchaseResponseDTO::from).toList();
    }

    private void syncFromSearch(String externalReference) {
        try {
            JsonNode results = mp.searchPaymentsByExternalReference(externalReference).path("results");
            List<JsonNode> payments = new ArrayList<>();
            results.forEach(payments::add);
            Collections.reverse(payments); // del más viejo al más nuevo: el último estado es el que queda
            payments.forEach(this::apply);
        } catch (PaymentException e) {
            log.warn("No se pudo sincronizar la compra {}: {}", externalReference, e.getMessage());
        }
    }

    private static boolean needsSync(Purchase p) {
        return p.getStatus() == PurchaseStatus.CREATED
                || p.getStatus() == PurchaseStatus.PENDING
                || p.getStatus() == PurchaseStatus.REFUND_PENDING;
    }

    private Purchase findForParticipant(String externalReference, int userId) {
        Purchase p = purchaseRepo.findByExternalReference(externalReference)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "Compra no encontrada"));
        if (p.getBuyerId() != userId && p.getSellerId() != userId) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "No tenés acceso a esta compra");
        }
        return p;
    }
}
