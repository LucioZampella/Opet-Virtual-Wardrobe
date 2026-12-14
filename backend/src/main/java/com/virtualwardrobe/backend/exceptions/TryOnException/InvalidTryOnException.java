package com.virtualwardrobe.backend.exceptions.TryOnException;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.BAD_REQUEST)
public class InvalidTryOnException extends RuntimeException {
    public InvalidTryOnException(String message) {
        super(message);
    }
}
