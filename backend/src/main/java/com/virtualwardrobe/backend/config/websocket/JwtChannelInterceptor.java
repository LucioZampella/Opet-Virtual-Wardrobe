package com.virtualwardrobe.backend.config.websocket;

import com.virtualwardrobe.backend.security.JwtUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.security.Principal;

// Autenticación del WebSocket.
//
// El JwtFilter no sirve acá: el navegador no puede mandar headers en el handshake del WebSocket.
// Por eso el token viaja en el frame CONNECT de STOMP y se valida en este interceptor.
// Si es válido, la sesión queda asociada a un Principal cuyo nombre es el userId,
// y así convertAndSendToUser("15", ...) le llega solo al usuario 15.
@Component
public class JwtChannelInterceptor implements ChannelInterceptor {

    @Autowired
    private JwtUtil jwtUtil;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();

        if (StompCommand.CONNECT.equals(command)) {
            String authHeader = accessor.getFirstNativeHeader("Authorization");
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                throw new MessageDeliveryException("Error 401: Falta el token");
            }
            String token = authHeader.substring(7);
            try {
                String username = jwtUtil.extraerUsername(token);
                if (!jwtUtil.validateToken(token, username)) {
                    throw new MessageDeliveryException("Error 401: Token inválido");
                }
                int userId = jwtUtil.extraerUserId(token);
                accessor.setUser(new StompPrincipal(String.valueOf(userId)));
            } catch (MessageDeliveryException e) {
                throw e;
            } catch (RuntimeException e) {
                // Token vencido, mal firmado o mal formado.
                throw new MessageDeliveryException("Error 401: Token inválido o vencido");
            }
            return message;
        }

        // Cualquier otro frame requiere haber hecho CONNECT con un token válido.
        if (accessor.getUser() == null
                && (StompCommand.SUBSCRIBE.equals(command) || StompCommand.SEND.equals(command))) {
            throw new MessageDeliveryException("Error 401: No autenticado");
        }

        // Solo se permite suscribirse a las colas propias (/user/queue/...).
        // Así nadie puede escuchar las colas internas de otra sesión.
        if (StompCommand.SUBSCRIBE.equals(command)) {
            String destination = accessor.getDestination();
            if (destination == null || !destination.startsWith("/user/queue/")) {
                throw new MessageDeliveryException("Error 403: Destino no permitido");
            }
        }

        return message;
    }

    private record StompPrincipal(String name) implements Principal {
        @Override
        public String getName() {
            return name;
        }
    }
}
