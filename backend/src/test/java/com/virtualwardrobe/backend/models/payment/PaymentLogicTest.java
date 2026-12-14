package com.virtualwardrobe.backend.models.payment;

import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;

// Tests unitarios (sin base ni Mercado Pago) de la lógica de estados y de la firma del webhook.
class PaymentLogicTest {

    @Test
    void mapeaLosEstadosDeMercadoPago() {
        assertEquals(PurchaseStatus.APPROVED, PaymentProcessor.map("approved"));
        assertEquals(PurchaseStatus.PENDING, PaymentProcessor.map("pending"));
        assertEquals(PurchaseStatus.PENDING, PaymentProcessor.map("in_process"));
        assertEquals(PurchaseStatus.REJECTED, PaymentProcessor.map("rejected"));
        assertEquals(PurchaseStatus.CANCELLED, PaymentProcessor.map("cancelled"));
        assertEquals(PurchaseStatus.REFUNDED, PaymentProcessor.map("refunded"));
        assertEquals(PurchaseStatus.REFUNDED, PaymentProcessor.map("charged_back"));
        assertNull(PaymentProcessor.map("algo_raro"));
        assertNull(PaymentProcessor.map(null));
    }

    private static PaymentService serviceWithSecret(String secret) {
        return new PaymentService(null, null, null, "http://localhost:5173", "", secret, "ARS", false, 60);
    }

    private static String sign(String secret, String manifest) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(manifest.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void aceptaFirmaValidaYRechazaAlterada() throws Exception {
        PaymentService service = serviceWithSecret("secreto");
        String v1 = sign("secreto", "id:123456;request-id:req-1;ts:1704908010;");

        assertTrue(service.isValidSignature("ts=1704908010,v1=" + v1, "req-1", "123456"));
        assertFalse(service.isValidSignature("ts=1704908010,v1=" + v1, "req-1", "999999"));
        assertFalse(service.isValidSignature("ts=1704908011,v1=" + v1, "req-1", "123456"));
        assertFalse(service.isValidSignature(null, "req-1", "123456"));
    }

    @Test
    void sinSecretoNoSeValidaFirma() {
        assertTrue(serviceWithSecret("").isValidSignature(null, null, "1"));
    }
}
