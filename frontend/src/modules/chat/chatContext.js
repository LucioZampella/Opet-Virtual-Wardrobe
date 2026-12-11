import { createContext, useContext } from "react";

// Estado global del chat:
// - unreadTotal: mensajes sin leer en todos los chats (badge del Navbar).
// - activeConversationId: el chat que el usuario tiene abierto ahora, para no notificar
//   ni sumar no leídos de lo que ya está viendo.
export const ChatContext = createContext({
    unreadTotal: 0,
    activeConversationId: null,
    setActiveConversation: () => {},
    refreshUnread: () => {},
});

export function useChat() {
    return useContext(ChatContext);
}
