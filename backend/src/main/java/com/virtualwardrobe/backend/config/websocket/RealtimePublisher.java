package com.virtualwardrobe.backend.config.websocket;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

// Envía eventos en tiempo real a un usuario puntual.
//
// Si hay una transacción en curso, el envío se hace DESPUÉS del commit: así el cliente nunca recibe
// un mensaje que todavía no está guardado (o que terminó en rollback).
@Component
public class RealtimePublisher {

    public static final String MESSAGES_QUEUE = "/queue/messages";
    public static final String NOTIFICATIONS_QUEUE = "/queue/notifications";
    public static final String TRYON_QUEUE = "/queue/tryon";

    @Autowired
    private SimpMessagingTemplate messagingTemplate;

    public void sendToUser(int userId, String queue, Object payload) {
        Runnable send = () -> {
            try {
                messagingTemplate.convertAndSendToUser(String.valueOf(userId), queue, payload);
            } catch (RuntimeException e) {
                // El dato ya está guardado: si falla el envío en vivo, el cliente lo recupera por REST.
                System.err.println("No se pudo enviar por WebSocket a " + userId + ": " + e.getMessage());
            }
        };

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }
}
