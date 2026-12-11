import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Navbar from "../../components/Navbar.jsx";
import { chatApi } from "../../modules/chat/chatApi.js";
import { useChat } from "../../modules/chat/chatContext.js";
import { QUEUES, useSocket, useSocketSubscription } from "../../modules/socket/socketContext.js";
import ConversationList from "./ConversationList.jsx";
import ChatWindow from "./ChatWindow.jsx";

const byRecent = (a, b) =>
    new Date(b.lastMessageAt ?? b.createdAt) - new Date(a.lastMessageAt ?? a.createdAt);

// /chats             → bandeja de entrada
// /chats/:conversationId → bandeja + chat abierto (en el celular se muestra solo el chat)
function Chats() {
    const { conversationId: idParam } = useParams();
    const conversationId = idParam ? Number(idParam) : null;
    const navigate = useNavigate();
    const { connectionCount } = useSocket();
    const { activeConversationId } = useChat();
    const myId = Number(localStorage.getItem("userId"));

    const [conversations, setConversations] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadConversations = useCallback(async () => {
        try {
            const list = await chatApi.list();
            setConversations(list.sort(byRecent));
        } catch {
            // Se reintenta en la próxima reconexión.
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadConversations();
    }, [loadConversations, connectionCount]);

    // Si el chat abierto es nuevo (recién creado desde la Tienda) y no está en la lista, se recarga.
    useEffect(() => {
        if (conversationId && !loading && !conversations.some((c) => c.id === conversationId)) {
            loadConversations();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [conversationId]);

    // Mensaje nuevo: se actualiza la vista previa, los no leídos y el orden de la bandeja.
    useSocketSubscription(QUEUES.MESSAGES, (message) => {
        // Chat que todavía no está en la bandeja (alguien te escribió por primera vez).
        if (!conversations.some((c) => c.id === message.conversationId)) {
            loadConversations();
            return;
        }
        const fromOther = message.senderId !== myId;
        const isOpen = message.conversationId === activeConversationId;
        setConversations((prev) =>
            prev
                .map((c) =>
                    c.id === message.conversationId
                        ? {
                            ...c,
                            lastMessage: message,
                            lastMessageAt: message.sentAt,
                            unreadCount: fromOther && !isOpen ? c.unreadCount + 1 : c.unreadCount,
                        }
                        : c
                )
                .sort(byRecent)
        );
    });

    const updateConversation = useCallback((id, changes) => {
        setConversations((prev) =>
            prev.map((c) => (c.id === id ? { ...c, ...changes } : c)).sort(byRecent)
        );
    }, []);

    return (
        <div className="min-h-screen bg-[#2a2622]">
            <Navbar />

            <div className="fixed inset-x-0 top-14 bottom-16 flex justify-center">
                <div className="w-full max-w-4xl flex min-h-0 md:border-x border-[#3a3530] bg-[#221f1c]">

                    {/* Bandeja */}
                    <aside
                        className={`${conversationId ? "hidden md:flex" : "flex"} w-full md:w-80 flex-col min-h-0 md:border-r border-[#3a3530]`}
                    >
                        <div className="px-4 pt-6 pb-4 border-b border-[#3a3530]">
                            <p className="text-[#6b6258] text-[10px] tracking-[0.3em] uppercase mb-1">Opet</p>
                            <h2 className="text-[#e8d5b0] text-2xl font-light tracking-widest">Mensajes</h2>
                            <div className="w-8 h-px bg-[#c49a6c] mt-2" />
                        </div>
                        <div className="flex-1 overflow-y-auto">
                            <ConversationList
                                conversations={conversations}
                                activeId={conversationId}
                                myId={myId}
                                loading={loading}
                                onSelect={(id) => navigate(`/chats/${id}`)}
                            />
                        </div>
                    </aside>

                    {/* Chat abierto */}
                    <main className={`${conversationId ? "flex" : "hidden md:flex"} flex-1 flex-col min-h-0`}>
                        {conversationId ? (
                            <ChatWindow
                                key={conversationId}
                                conversationId={conversationId}
                                myId={myId}
                                onBack={() => navigate("/chats")}
                                onConversationChange={updateConversation}
                            />
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-6 bg-[#2a2622]">
                                <div className="w-8 h-px bg-[#c49a6c]" />
                                <p className="text-[#e8d5b0] text-sm font-light tracking-widest uppercase">Elegí una conversación</p>
                                <p className="text-[#6b6258] text-xs">o consultá por una prenda desde la Tienda.</p>
                                <button
                                    onClick={() => navigate("/store")}
                                    className="mt-2 px-5 py-2 border border-[#4a4540] hover:border-[#c49a6c] text-[#8a7d6e] hover:text-[#c49a6c] text-[10px] tracking-[0.2em] uppercase transition-colors duration-300"
                                >
                                    Ir a la Tienda
                                </button>
                            </div>
                        )}
                    </main>
                </div>
            </div>
        </div>
    );
}

export default Chats;
