package com.virtualwardrobe.backend.config.websocket;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

// Configuración de STOMP sobre WebSocket.
//
// - El cliente se conecta a ws://<host>/websocket mandando "Authorization: Bearer <token>" en el frame CONNECT.
// - Se suscribe a /user/queue/messages (mensajes de chat) y /user/queue/notifications (notificaciones).
// - El servidor le escribe a un usuario puntual con SimpMessagingTemplate.convertAndSendToUser(userId, ...).
//
// Los mensajes se ENVÍAN por REST (POST /api/conversations/{id}/messages); el socket solo se usa para recibir.
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    // Orígenes permitidos separados por coma. En producción se define con la variable WEBSOCKET_ALLOWED_ORIGINS.
    @Value("${websocket.allowed-origins:http://localhost:5173}")
    private String[] allowedOrigins;

    @Autowired
    private JwtChannelInterceptor jwtChannelInterceptor;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/websocket")
                .setAllowedOriginPatterns(allowedOrigins);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        ThreadPoolTaskScheduler heartbeatScheduler = new ThreadPoolTaskScheduler();
        heartbeatScheduler.setPoolSize(1);
        heartbeatScheduler.setThreadNamePrefix("ws-heartbeat-");
        heartbeatScheduler.initialize();

        registry.enableSimpleBroker("/queue")
                // Heartbeats cada 10s: evitan que proxies/hostings corten la conexión por inactividad.
                .setHeartbeatValue(new long[]{10000, 10000})
                .setTaskScheduler(heartbeatScheduler);
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(jwtChannelInterceptor);
    }
}
