import { createContext, useContext, useEffect, useRef } from "react";

// Colas a las que se suscribe el usuario (el backend le escribe solo a él).
export const QUEUES = {
    MESSAGES: "/user/queue/messages",
    NOTIFICATIONS: "/user/queue/notifications",
    TRYON: "/user/queue/tryon",
};

export const SocketContext = createContext({
    connected: false,
    connectionCount: 0,
    subscribe: () => () => {},
});

export function useSocket() {
    return useContext(SocketContext);
}

// Escucha un destino mientras el componente está montado. El handler puede cambiar en cada render.
export function useSocketSubscription(destination, handler) {
    const { subscribe } = useSocket();
    const handlerRef = useRef(handler);

    useEffect(() => {
        handlerRef.current = handler;
    });

    useEffect(() => subscribe(destination, (payload) => handlerRef.current(payload)), [destination, subscribe]);
}
