import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Spinner from "../../components/Spinner.jsx";
import { chatApi, mergeMessages, PAGE_SIZE } from "../../modules/chat/chatApi.js";
import { useChat } from "../../modules/chat/chatContext.js";
import { QUEUES, useSocket, useSocketSubscription } from "../../modules/socket/socketContext.js";
import { formatDay, formatPrice, formatTime, isNewDay } from "./chatFormat.js";

const MAX_LENGTH = 1000;

// Un chat abierto: encabezado con la prenda, historial y caja de texto.
function ChatWindow({ conversationId, myId, onBack, onConversationChange }) {
    const navigate = useNavigate();
    const { connected, connectionCount } = useSocket();
    const { setActiveConversation, refreshUnread } = useChat();

    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [error, setError] = useState(null);
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);

    const scrollRef = useRef(null);
    const inputRef = useRef(null);
    const scrollModeRef = useRef("bottom"); // "bottom" | "keep" (al cargar mensajes viejos) | "none"
    const prevScrollHeightRef = useRef(0);
    const firstConnectionRef = useRef(connectionCount);

    // Mientras el chat está abierto no se suman no leídos ni se muestran toasts de este chat.
    useEffect(() => {
        setActiveConversation(conversationId);
        return () => setActiveConversation(null);
    }, [conversationId, setActiveConversation]);

    const markRead = useCallback(async () => {
        try {
            await chatApi.markRead(conversationId);
            onConversationChange?.(conversationId, { unreadCount: 0 });
            refreshUnread();
        } catch {
            // Si falla, se vuelve a intentar con el próximo mensaje.
        }
    }, [conversationId, onConversationChange, refreshUnread]);

    // Carga inicial.
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);
        setMessages([]);
        setConversation(null);
        setText("");

        Promise.all([chatApi.get(conversationId), chatApi.messages(conversationId)])
            .then(([conv, msgs]) => {
                if (cancelled) return;
                setConversation(conv);
                scrollModeRef.current = "bottom";
                setMessages(msgs);
                setHasMore(msgs.length === PAGE_SIZE);
                markRead();
            })
            .catch((e) => {
                if (cancelled) return;
                if (e.status === 403) setError("No tenés acceso a esta conversación.");
                else if (e.status === 404) setError("Esta conversación no existe.");
                else setError("No se pudo cargar la conversación.");
            })
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [conversationId]);

    // Al reconectar se piden los últimos mensajes por si llegó alguno mientras no había conexión.
    useEffect(() => {
        if (connectionCount <= firstConnectionRef.current || loading || error) return;
        chatApi.messages(conversationId)
            .then((msgs) => {
                scrollModeRef.current = "bottom";
                setMessages((prev) => mergeMessages(prev, msgs));
                markRead();
            })
            .catch(() => {});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [connectionCount]);

    // Mensajes en tiempo real.
    useSocketSubscription(QUEUES.MESSAGES, (message) => {
        if (message.conversationId !== conversationId) return;
        const el = scrollRef.current;
        const nearBottom = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        scrollModeRef.current = nearBottom || message.senderId === myId ? "bottom" : "none";
        setMessages((prev) => mergeMessages(prev, [message]));
        if (message.senderId !== myId) markRead();
    });

    // Scroll: abajo con mensajes nuevos; mantener la posición al cargar mensajes viejos.
    useLayoutEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        if (scrollModeRef.current === "bottom") {
            el.scrollTop = el.scrollHeight;
        } else if (scrollModeRef.current === "keep") {
            el.scrollTop = el.scrollHeight - prevScrollHeightRef.current;
        }
        scrollModeRef.current = "none";
    }, [messages]);

    const loadOlder = async () => {
        if (loadingOlder || messages.length === 0) return;
        setLoadingOlder(true);
        try {
            const older = await chatApi.messages(conversationId, messages[0].id);
            prevScrollHeightRef.current = scrollRef.current?.scrollHeight ?? 0;
            scrollModeRef.current = "keep";
            setMessages((prev) => mergeMessages(prev, older));
            setHasMore(older.length === PAGE_SIZE);
        } catch {
            toast.error("No se pudieron cargar mensajes anteriores.");
        } finally {
            setLoadingOlder(false);
        }
    };

    const send = async (e) => {
        e?.preventDefault();
        const content = text.trim();
        if (!content || sending) return;

        setSending(true);
        try {
            const message = await chatApi.send(conversationId, content);
            scrollModeRef.current = "bottom";
            setMessages((prev) => mergeMessages(prev, [message]));
            setText("");
            onConversationChange?.(conversationId, { lastMessage: message, lastMessageAt: message.sentAt });
        } catch (err) {
            toast.error(err.message || "No se pudo enviar el mensaje.");
        } finally {
            setSending(false);
            inputRef.current?.focus();
        }
    };

    // Enter envía, Shift+Enter hace salto de línea.
    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
        }
    };

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <p className="text-[#6b6258] text-xs tracking-widest uppercase animate-pulse">Cargando...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
                <p className="text-[#8a7d6e] text-sm">{error}</p>
                <button
                    onClick={onBack}
                    className="px-5 py-2 border border-[#4a4540] hover:border-[#c49a6c] text-[#8a7d6e] hover:text-[#c49a6c] text-[10px] tracking-[0.2em] uppercase transition-colors duration-300"
                >
                    Volver a mensajes
                </button>
            </div>
        );
    }

    const otherLabel = conversation.otherUsername ? `@${conversation.otherUsername}` : `usuario #${conversation.otherUserId}`;
    const role = conversation.currentUserIsSeller ? "Comprador" : "Vendedor";

    return (
        <div className="flex-1 flex flex-col min-h-0">
            {/* Encabezado: prenda + otro participante */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#3a3530] bg-[#221f1c]">
                <button
                    onClick={onBack}
                    className="md:hidden p-1 -ml-1 text-[#6b6258] hover:text-[#c49a6c] transition-colors"
                    aria-label="Volver"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
                    </svg>
                </button>

                {conversation.clotheImageUrl ? (
                    <img src={conversation.clotheImageUrl} alt="" className="w-11 h-11 object-cover border border-[#3a3530] flex-shrink-0" />
                ) : (
                    <div className="w-11 h-11 bg-[#2a2622] border border-[#3a3530] flex-shrink-0" />
                )}

                <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                        <p className="text-[#e8d5b0] text-sm tracking-wide truncate">
                            {conversation.clotheName ?? "Publicación eliminada"}
                        </p>
                        {conversation.price != null && (
                            <span className="text-[#c49a6c] text-xs tracking-[0.15em] flex-shrink-0">
                                {formatPrice(conversation.price)}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                        <button
                            onClick={() => navigate(`/profile/${conversation.otherUserId}`)}
                            className="text-[#8a7d6e] hover:text-[#c49a6c] text-xs transition-colors truncate"
                        >
                            {otherLabel}
                        </button>
                        <span className="text-[#6b6258] text-[9px] tracking-[0.2em] uppercase border border-[#3a3530] px-1.5 py-px">
                            {role}
                        </span>
                    </div>
                </div>

                <span
                    title={connected ? "Conectado" : "Reconectando..."}
                    className={`w-2 h-2 rounded-full flex-shrink-0 ${connected ? "bg-[#c49a6c]" : "bg-[#4a4540] animate-pulse"}`}
                />
            </div>

            {!conversation.listingAvailable && (
                <div className="px-4 py-2 bg-[#2a2622] border-b border-[#3a3530] text-[#8a7d6e] text-[10px] tracking-[0.15em] uppercase text-center">
                    {conversation.listingStatus === "SOLD" ? "Esta prenda ya se vendió" : "Esta publicación ya no está disponible"}
                </div>
            )}

            {/* Mensajes */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 bg-[#2a2622]">
                {hasMore && (
                    <div className="flex justify-center mb-4">
                        <button
                            onClick={loadOlder}
                            disabled={loadingOlder}
                            className="px-4 py-1.5 border border-[#3a3530] hover:border-[#c49a6c] text-[#6b6258] hover:text-[#c49a6c] text-[9px] tracking-[0.2em] uppercase transition-colors disabled:opacity-50 flex items-center gap-2"
                        >
                            {loadingOlder ? <><Spinner size={3} color="#c49a6c" /> Cargando...</> : "Mensajes anteriores"}
                        </button>
                    </div>
                )}

                {messages.length === 0 && (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-2">
                        <div className="w-6 h-px bg-[#c49a6c]" />
                        <p className="text-[#8a7d6e] text-xs tracking-wide">
                            {conversation.currentUserIsSeller
                                ? "Todavía no hay mensajes."
                                : "Escribile al vendedor para consultar por esta prenda."}
                        </p>
                    </div>
                )}

                {messages.map((m, i) => {
                    const mine = m.senderId === myId;
                    const prev = messages[i - 1];
                    const showDay = isNewDay(prev, m);
                    const grouped = !showDay && prev && prev.senderId === m.senderId;

                    return (
                        <div key={m.id}>
                            {showDay && (
                                <div className="flex items-center gap-3 my-4">
                                    <div className="flex-1 h-px bg-[#3a3530]" />
                                    <span className="text-[#6b6258] text-[9px] tracking-[0.25em] uppercase">{formatDay(m.sentAt)}</span>
                                    <div className="flex-1 h-px bg-[#3a3530]" />
                                </div>
                            )}
                            <div className={`flex ${mine ? "justify-end" : "justify-start"} ${grouped ? "mt-1" : "mt-3"}`}>
                                <div
                                    className={`max-w-[78%] px-3 py-2 ${
                                        mine
                                            ? "bg-[#c49a6c] text-[#221f1c]"
                                            : "bg-[#221f1c] text-[#e8d5b0] border border-[#3a3530]"
                                    }`}
                                >
                                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{m.content}</p>
                                    <p className={`text-[9px] tracking-wider mt-1 text-right ${mine ? "text-[#221f1c]/60" : "text-[#6b6258]"}`}>
                                        {formatTime(m.sentAt)}
                                        {mine && m.readAt && " · Leído"}
                                    </p>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Caja de texto */}
            <form onSubmit={send} className="flex items-end gap-3 px-4 py-3 border-t border-[#3a3530] bg-[#221f1c]">
                <div className="flex-1">
                    <textarea
                        ref={inputRef}
                        value={text}
                        onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))}
                        onKeyDown={handleKeyDown}
                        rows={1}
                        placeholder="Escribí un mensaje..."
                        className="w-full max-h-32 resize-none bg-transparent border-b border-[#4a4540] focus:border-[#c49a6c] text-[#e8d5b0] placeholder:text-[#6b6258] text-sm py-2 outline-none transition-colors duration-300"
                    />
                    {text.length > MAX_LENGTH - 100 && (
                        <p className="text-[#6b6258] text-[9px] tracking-wider text-right mt-1">
                            {text.length}/{MAX_LENGTH}
                        </p>
                    )}
                </div>
                <button
                    type="submit"
                    disabled={!text.trim() || sending}
                    className="px-5 py-2 bg-[#c49a6c] hover:bg-[#d4aa7c] disabled:opacity-40 disabled:cursor-not-allowed text-[#221f1c] text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center"
                >
                    {sending ? <Spinner size={3} /> : "Enviar"}
                </button>
            </form>
        </div>
    );
}

export default ChatWindow;
