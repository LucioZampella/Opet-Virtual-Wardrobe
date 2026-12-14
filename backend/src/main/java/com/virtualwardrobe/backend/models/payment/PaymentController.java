package com.virtualwardrobe.backend.models.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.virtualwardrobe.backend.exceptions.PaymentException.PaymentException;
import com.virtualwardrobe.backend.models.payment.dto.CheckoutResponseDTO;
import com.virtualwardrobe.backend.models.payment.dto.PurchaseResponseDTO;
import com.virtualwardrobe.backend.security.JwtUtil;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/payments")
public class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);

    private final PaymentService service;
    private final JwtUtil jwtUtil;

    public PaymentController(PaymentService service, JwtUtil jwtUtil) {
        this.service = service;
        this.jwtUtil = jwtUtil;
    }

    private int userId(String authHeader) {
        return jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
    }

    /** Inicia la compra de una publicación: devuelve la URL del checkout de Mercado Pago. */
    @PostMapping("/checkout/{listingId}")
    public ResponseEntity<CheckoutResponseDTO> checkout(@PathVariable int listingId,
                                                        @RequestHeader("Authorization") String authHeader) {
        return ResponseEntity.ok(service.startCheckout(listingId, userId(authHeader)));
    }

    /** Estado de una compra (se sincroniza con Mercado Pago). paymentId viene en la URL de retorno. */
    @GetMapping("/purchases/{externalReference}")
    public ResponseEntity<PurchaseResponseDTO> getPurchase(@PathVariable String externalReference,
                                                           @RequestParam(required = false) Long paymentId,
                                                           @RequestHeader("Authorization") String authHeader) {
        return ResponseEntity.ok(service.getAndSync(externalReference, userId(authHeader), paymentId));
    }

    @PostMapping("/purchases/{externalReference}/cancel")
    public ResponseEntity<PurchaseResponseDTO> cancel(@PathVariable String externalReference,
                                                      @RequestHeader("Authorization") String authHeader) {
        return ResponseEntity.ok(service.cancel(externalReference, userId(authHeader)));
    }

    @GetMapping("/my-purchases")
    public ResponseEntity<List<PurchaseResponseDTO>> myPurchases(@RequestHeader("Authorization") String authHeader) {
        return ResponseEntity.ok(service.myPurchases(userId(authHeader)));
    }

    @GetMapping("/my-sales")
    public ResponseEntity<List<PurchaseResponseDTO>> mySales(@RequestHeader("Authorization") String authHeader) {
        return ResponseEntity.ok(service.mySales(userId(authHeader)));
    }

    /**
     * Webhook de Mercado Pago (público). Soporta el formato nuevo
     * (?type=payment&data.id=123 + body {"type":"payment","data":{"id":"123"}})
     * y el IPN viejo (?topic=payment&id=123). Otros tópicos se ignoran con 200.
     */
    @PostMapping("/webhook")
    public ResponseEntity<Void> webhook(@RequestParam(required = false) String type,
                                        @RequestParam(required = false) String topic,
                                        @RequestParam(name = "data.id", required = false) String dataId,
                                        @RequestParam(required = false) String id,
                                        @RequestHeader(name = "x-signature", required = false) String xSignature,
                                        @RequestHeader(name = "x-request-id", required = false) String xRequestId,
                                        @RequestBody(required = false) JsonNode body) {
        String kind = type != null ? type : topic;
        if (kind == null && body != null) kind = body.path("type").asText(null);

        String paymentId = dataId != null ? dataId : id;
        if (paymentId == null && body != null) paymentId = body.path("data").path("id").asText(null);

        if (!"payment".equals(kind) || paymentId == null) {
            return ResponseEntity.ok().build();
        }
        // La firma solo se envía en el formato nuevo (con data.id en la query).
        if (dataId != null && !service.isValidSignature(xSignature, xRequestId, dataId)) {
            log.warn("Webhook de Mercado Pago con firma inválida (pago {})", paymentId);
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        long parsedId;
        try {
            parsedId = Long.parseLong(paymentId);
        } catch (NumberFormatException e) {
            return ResponseEntity.ok().build();
        }

        try {
            service.handlePaymentNotification(parsedId);
            return ResponseEntity.ok().build();
        } catch (PaymentException e) {
            if (e.getStatus() == HttpStatus.NOT_FOUND) {
                return ResponseEntity.ok().build(); // pago inexistente (p.ej. notificación de prueba)
            }
            // Error transitorio: devolvemos 500 para que Mercado Pago reintente.
            log.error("Error procesando webhook del pago {}: {}", parsedId, e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
}
