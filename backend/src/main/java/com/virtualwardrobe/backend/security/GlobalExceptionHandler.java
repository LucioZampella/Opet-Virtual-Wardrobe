package com.virtualwardrobe.backend.security;

//
// es el encargado de dar las excepciones globales y dar el  mensaje de los errores contemplados en el backend
//


import com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException;
import com.virtualwardrobe.backend.exceptions.ClotheException.InvalidClotheException;
import com.virtualwardrobe.backend.exceptions.ConversationException.ConversationAccessDeniedException;
import com.virtualwardrobe.backend.exceptions.ConversationException.ConversationNotFoundException;
import com.virtualwardrobe.backend.exceptions.ConversationException.InvalidConversationException;
import com.virtualwardrobe.backend.exceptions.OutfitException.InvalidOutfitException;
import com.virtualwardrobe.backend.exceptions.PaymentException.PaymentException;
import com.virtualwardrobe.backend.exceptions.StoreException.InvalidStoreException;
import com.virtualwardrobe.backend.exceptions.TryOnException.InvalidTryOnException;
import com.virtualwardrobe.backend.exceptions.UserException.InvalidUserException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(RuntimeException.class)

    public ResponseEntity<String> handleRuntimeException(RuntimeException e) {
        String mensaje = e.getMessage() == null ? "Error interno" : e.getMessage();
        if (mensaje.startsWith("Error 404")) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(mensaje);
        } else if (mensaje.startsWith("Error 409")) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(mensaje);
        } else if (mensaje.startsWith("Error 400")) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(mensaje);
        }
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(mensaje);
    }

    @ExceptionHandler(org.springframework.web.bind.MethodArgumentNotValidException.class)
    public ResponseEntity<String> handleValidationException(org.springframework.web.bind.MethodArgumentNotValidException e) {
        String mensaje = e.getBindingResult().getFieldErrors()
                .stream()
                .map(error -> error.getDefaultMessage())
                .findFirst()
                .orElse("Error de validación");
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(mensaje);
    }


    @ExceptionHandler({UsernameNotFoundException.class, BadCredentialsException.class})
    public ResponseEntity<String> handleAuthException(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Error 401: Credenciales inválidas");
    }

    @ExceptionHandler(InvalidOutfitException.class)
    public ResponseEntity<String> handleInvalidOutfit(InvalidOutfitException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    // --> El usuario está logueado pero no tiene permiso sobre el recurso: 403 (no 401, que es "no autenticado")
    @ExceptionHandler(UnauthorizedActionException.class)
    public ResponseEntity<String> handleUnauthorized(UnauthorizedActionException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ex.getMessage());
    }

    // --> Errores de reglas de negocio: 400
    @ExceptionHandler(InvalidClotheException.class)
    public ResponseEntity<String> handleUnauthorized(InvalidClotheException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    @ExceptionHandler(InvalidStoreException.class)
    public ResponseEntity<String> handleUnauthorized(InvalidStoreException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    @ExceptionHandler(InvalidUserException.class)
    public ResponseEntity<String> handleUnauthorized(InvalidUserException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    @ExceptionHandler(com.virtualwardrobe.backend.exceptions.PostException.InvalidPostException.class)
    public ResponseEntity<String> handleInvalidPost(com.virtualwardrobe.backend.exceptions.PostException.InvalidPostException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    // --> Violaciones de claves foráneas / únicas: no se devuelve el SQL al cliente
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<String> handleDataIntegrity(org.springframework.dao.DataIntegrityViolationException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body("No se puede completar la operación porque hay datos relacionados");
    }

    // --> Falta un parámetro obligatorio en la URL: 400
    @ExceptionHandler(org.springframework.web.bind.MissingServletRequestParameterException.class)
    public ResponseEntity<String> handleMissingParam(org.springframework.web.bind.MissingServletRequestParameterException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Falta el parámetro: " + ex.getParameterName());
    }

    // --- Prueba virtual ---
    @ExceptionHandler(InvalidTryOnException.class)
    public ResponseEntity<String> handleInvalidTryOn(InvalidTryOnException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    // --- Chat ---
    @ExceptionHandler(ConversationNotFoundException.class)
    public ResponseEntity<String> handleConversationNotFound(ConversationNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(ex.getMessage());
    }

    @ExceptionHandler(ConversationAccessDeniedException.class)
    public ResponseEntity<String> handleConversationAccessDenied(ConversationAccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(ex.getMessage());
    }

    @ExceptionHandler(InvalidConversationException.class)
    public ResponseEntity<String> handleInvalidConversation(InvalidConversationException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(ex.getMessage());
    }

    // --- Pagos ---
    @ExceptionHandler(PaymentException.class)
    public ResponseEntity<String> handlePayment(PaymentException ex) {
        return ResponseEntity.status(ex.getStatus()).body(ex.getMessage());
    }
}
