package com.virtualwardrobe.backend.models.payment;

// Estado de una compra dentro de OPET (no confundir con el status crudo de Mercado Pago,
// que se guarda tal cual en PaymentTransaction).
public enum PurchaseStatus {
    CREATED,        // se generó la preferencia, el comprador todavía no pagó
    PENDING,        // pago iniciado pero no acreditado (efectivo, revisión, etc.) -> la prenda queda reservada
    APPROVED,       // pago acreditado -> la publicación pasa a SOLD
    REJECTED,       // el pago fue rechazado (el comprador puede reintentar)
    CANCELLED,      // el comprador abandonó el checkout o el pago fue cancelado/expiró
    REFUND_PENDING, // hay que devolver el dinero (prenda ya vendida, monto inválido) y el reembolso no se confirmó
    REFUNDED        // el pago fue devuelto
}
