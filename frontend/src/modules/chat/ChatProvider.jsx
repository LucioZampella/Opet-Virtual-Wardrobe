import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi } from "./chatApi.js";
import { ChatContext } from "./chatContext.js";
import { QUEUES, useSocket, useSocketSubscription } from "../socket/socketContext.js";

export function ChatProvider({ token, children }) {
    const { connectionCount } = useSocket();
    const [unreadTotal, setUnreadTotal] = useState(0);
    const [activeConversationId, setActiveConversationId] = useState(null);
    const activeRef = useRef(null);

    const refreshUnread = useCallback(async () => {
        if (!token) return;
        try {
            const conversations = await chatApi.list();
            setUnreadTotal(conversations.reduce((sum, c) => sum + c.unreadCount, 0));
        } catch {
            // Sin conexión con el backend: se reintenta en la próxima reconexión.
        }
    }, [token]);

    // Al iniciar sesión y en cada reconexión se recalcula desde el backend.
    // (El setState ocurre después del fetch, no de forma sincrónica.)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        refreshUnread();
    }, [refreshUnread, connectionCount]);

    useSocketSubscription(QUEUES.MESSAGES, (message) => {
        const myId = Number(localStorage.getItem("userId"));
        if (message.senderId === myId) return;
        if (message.conversationId === activeRef.current) return;
        setUnreadTotal((n) => n + 1);
    });

    const setActiveConversation = useCallback((conversationId) => {
        activeRef.current = conversationId;
        setActiveConversationId(conversationId);
    }, []);

    const value = {
        unreadTotal: token ? unreadTotal : 0,
        activeConversationId,
        setActiveConversation,
        refreshUnread,
    };

    return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export default ChatProvider;
