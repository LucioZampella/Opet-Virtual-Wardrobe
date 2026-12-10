import { useCallback, useEffect, useRef, useState } from "react";
import { Client } from "@stomp/stompjs";
import { WS_URL } from "../config.js";
import { SocketContext } from "./socketContext.js";

// Una única conexión STOMP para toda la app.
//
// - Se conecta cuando hay token y se desconecta al cerrar sesión.
// - Reconecta sola cada 5s si se cae la conexión.
// - Los componentes se suscriben con useSocketSubscription(destino, handler).
// - connectionCount aumenta en cada (re)conexión: sirve para volver a pedir por REST
//   lo que pudo haber llegado mientras no había conexión.
export function SocketProvider({ token, children }) {
    const clientRef = useRef(null);
    const listenersRef = useRef(new Map());   // destino -> Set<handler>
    const serverSubsRef = useRef(new Map());  // destino -> suscripción STOMP
    const [connected, setConnected] = useState(false);
    const [connectionCount, setConnectionCount] = useState(0);

    // Una sola suscripción en el servidor por destino; el mensaje se reparte a todos los handlers.
    const subscribeOnServer = useCallback((client, destination) => {
        const serverSubs = serverSubsRef.current;
        if (serverSubs.has(destination)) return;
        const sub = client.subscribe(destination, (frame) => {
            let payload;
            try {
                payload = JSON.parse(frame.body);
            } catch {
                return;
            }
            listenersRef.current.get(destination)?.forEach((handler) => handler(payload));
        });
        serverSubs.set(destination, sub);
    }, []);

    useEffect(() => {
        if (!token) return undefined;
        const serverSubs = serverSubsRef.current;

        const client = new Client({
            brokerURL: WS_URL,
            connectHeaders: { Authorization: `Bearer ${token}` },
            reconnectDelay: 5000,
            heartbeatIncoming: 10000,
            heartbeatOutgoing: 10000,
            onConnect: () => {
                serverSubs.clear();
                listenersRef.current.forEach((_, destination) => subscribeOnServer(client, destination));
                setConnected(true);
                setConnectionCount((n) => n + 1);
            },
            onWebSocketClose: () => {
                serverSubs.clear();
                setConnected(false);
            },
            onStompError: (frame) => {
                const message = frame.headers?.message ?? "";
                console.error("WebSocket:", message);
                // Token vencido o inválido: no tiene sentido seguir reintentando con el mismo token.
                if (message.includes("401")) client.deactivate();
            },
        });

        client.activate();
        clientRef.current = client;

        return () => {
            client.deactivate();
            clientRef.current = null;
            serverSubs.clear();
            setConnected(false);
        };
    }, [token, subscribeOnServer]);

    const subscribe = useCallback((destination, handler) => {
        if (!listenersRef.current.has(destination)) {
            listenersRef.current.set(destination, new Set());
        }
        listenersRef.current.get(destination).add(handler);

        const client = clientRef.current;
        if (client?.connected) subscribeOnServer(client, destination);

        return () => {
            listenersRef.current.get(destination)?.delete(handler);
        };
    }, [subscribeOnServer]);

    return (
        <SocketContext.Provider value={{ connected, connectionCount, subscribe }}>
            {children}
        </SocketContext.Provider>
    );
}

export default SocketProvider;
