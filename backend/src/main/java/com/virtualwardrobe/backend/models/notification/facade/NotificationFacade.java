package com.virtualwardrobe.backend.models.notification.facade;

import com.virtualwardrobe.backend.models.notification.facade.strategy.NotificationStrategy;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class NotificationFacade {

    private final List<NotificationStrategy> strategies;

    @Autowired
    public NotificationFacade(@Qualifier("emailNotificationStrategy") NotificationStrategy emailStrategy,
                              @Qualifier("appNotificationStrategy") NotificationStrategy appStrategy) {
        this.strategies = List.of(appStrategy, emailStrategy);
    }

    public void notificate(int actorId, int receiverId, String type, String message) {
        strategies.forEach(s -> s.notify(actorId, receiverId, type, message));
    }

}
