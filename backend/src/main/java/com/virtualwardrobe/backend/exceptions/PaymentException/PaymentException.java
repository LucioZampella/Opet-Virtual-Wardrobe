package com.virtualwardrobe.backend.exceptions.PaymentException;

import lombok.Getter;
import org.springframework.http.HttpStatus;

// Error del flujo de compra/pago. Lleva el status HTTP con el que se responde al front.
@Getter
public class PaymentException extends RuntimeException {
    private final HttpStatus status;

    public PaymentException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }
}
