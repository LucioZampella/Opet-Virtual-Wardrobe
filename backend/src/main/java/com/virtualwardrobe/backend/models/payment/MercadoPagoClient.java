package com.virtualwardrobe.backend.models.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.virtualwardrobe.backend.exceptions.PaymentException.PaymentException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.Map;

// Cliente HTTP mínimo contra la API REST de Mercado Pago (Checkout Pro).
// https://www.mercadopago.com.ar/developers/es/reference
@Component
public class MercadoPagoClient {

    private static final Logger log = LoggerFactory.getLogger(MercadoPagoClient.class);

    private final RestClient http;
    private final boolean configured;

    public MercadoPagoClient(@Value("${mercadopago.access-token:}") String accessToken,
                             @Value("${mercadopago.api-url:https://api.mercadopago.com}") String apiUrl) {
        this.configured = accessToken != null && !accessToken.isBlank();
        this.http = RestClient.builder()
                .baseUrl(apiUrl)
                .defaultHeader("Authorization", "Bearer " + accessToken)
                .build();
    }

    private void ensureConfigured() {
        if (!configured) {
            throw new PaymentException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Los pagos no están configurados (falta MP_ACCESS_TOKEN)");
        }
    }

    /** Crea una preferencia de Checkout Pro. Devuelve el JSON de respuesta (id, init_point, sandbox_init_point). */
    public JsonNode createPreference(Map<String, Object> body, String idempotencyKey) {
        ensureConfigured();
        try {
            return http.post()
                    .uri("/checkout/preferences")
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Idempotency-Key", idempotencyKey)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            log.error("Mercado Pago rechazó la preferencia: {} {}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "Mercado Pago no pudo generar el checkout");
        } catch (RestClientException e) {
            log.error("Error de conexión con Mercado Pago", e);
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "No se pudo conectar con Mercado Pago");
        }
    }

    /** Consulta el estado real de un pago. Es la única fuente de verdad sobre el estado. */
    public JsonNode getPayment(long paymentId) {
        ensureConfigured();
        try {
            return http.get()
                    .uri("/v1/payments/{id}", paymentId)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                throw new PaymentException(HttpStatus.NOT_FOUND, "Pago no encontrado en Mercado Pago");
            }
            log.error("Error consultando pago {}: {} {}", paymentId, e.getStatusCode(), e.getResponseBodyAsString());
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "No se pudo consultar el pago");
        } catch (RestClientException e) {
            log.error("Error de conexión consultando pago {}", paymentId, e);
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "No se pudo conectar con Mercado Pago");
        }
    }

    /** Busca los pagos asociados a una external_reference (sirve si el webhook no llegó, p.ej. en local). */
    public JsonNode searchPaymentsByExternalReference(String externalReference) {
        ensureConfigured();
        try {
            return http.get()
                    .uri(uri -> uri.path("/v1/payments/search")
                            .queryParam("external_reference", externalReference)
                            .queryParam("sort", "date_created")
                            .queryParam("criteria", "desc")
                            .build())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException e) {
            log.error("Error buscando pagos para {}", externalReference, e);
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "No se pudo consultar Mercado Pago");
        }
    }

    /** Devuelve el total de un pago. Idempotente por paymentId. */
    public void refundPayment(long paymentId) {
        ensureConfigured();
        http.post()
                .uri("/v1/payments/{id}/refunds", paymentId)
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Idempotency-Key", "refund-" + paymentId)
                .body(Map.of())
                .retrieve()
                .toBodilessEntity();
    }
}
