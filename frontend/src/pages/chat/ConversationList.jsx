import { formatShort } from "./chatFormat.js";

// Bandeja de entrada: un ítem por conversación, el más reciente arriba.
function ConversationList({ conversations, activeId, myId, loading, onSelect }) {
    if (loading) {
        return (
            <div className="flex flex-col">
                {[0, 1, 2].map((i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-4 border-b border-[#3a3530]">
                        <div className="w-11 h-11 rounded-full bg-[#3a3530] animate-pulse" />
                        <div className="flex-1 flex flex-col gap-2">
                            <div className="h-2.5 w-24 bg-[#3a3530] rounded animate-pulse" />
                            <div className="h-2 w-36 bg-[#3a3530] rounded animate-pulse" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (conversations.length === 0) {
        return (
            <div className="px-6 py-12 text-center">
                <p className="text-[#8a7d6e] text-xs tracking-wide">Todavía no tenés conversaciones.</p>
                <p className="text-[#6b6258] text-[10px] tracking-wide mt-2 leading-relaxed">
                    Entrá a la Tienda y tocá <span className="text-[#c49a6c]">Consultar</span> en una prenda
                    para hablar con quien la vende.
                </p>
            </div>
        );
    }

    return (
        <ul className="flex flex-col">
            {conversations.map((c) => {
                const isActive = c.id === activeId;
                const hasUnread = c.unreadCount > 0 && !isActive;
                const last = c.lastMessage;
                const preview = last
                    ? `${last.senderId === myId ? "Vos: " : ""}${last.content}`
                    : "Conversación iniciada";

                return (
                    <li key={c.id}>
                        <button
                            onClick={() => onSelect(c.id)}
                            className={`w-full flex items-center gap-3 px-4 py-3 border-b border-[#3a3530] border-l-2 text-left transition-colors duration-200 ${
                                isActive
                                    ? "bg-[#2a2622] border-l-[#c49a6c]"
                                    : "border-l-transparent hover:bg-[#2a2622]/60"
                            }`}
                        >
                            <div className="relative flex-shrink-0">
                                {c.otherAvatarUrl ? (
                                    <img
                                        src={c.otherAvatarUrl}
                                        alt=""
                                        className="w-11 h-11 rounded-full object-cover border border-[#3a3530]"
                                    />
                                ) : (
                                    <div className="w-11 h-11 rounded-full border border-[#3a3530] bg-[#2a2622] flex items-center justify-center text-[#c49a6c] text-sm uppercase">
                                        {(c.otherUsername ?? "?").charAt(0)}
                                    </div>
                                )}
                                {c.clotheImageUrl && (
                                    <img
                                        src={c.clotheImageUrl}
                                        alt=""
                                        className="absolute -bottom-1 -right-1 w-5 h-5 object-cover border border-[#221f1c]"
                                    />
                                )}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className={`text-sm truncate text-[#e8d5b0] ${hasUnread ? "font-medium" : ""}`}>
                                        @{c.otherUsername ?? `usuario #${c.otherUserId}`}
                                    </span>
                                    <span className={`text-[9px] tracking-wider flex-shrink-0 ${hasUnread ? "text-[#c49a6c]" : "text-[#6b6258]"}`}>
                                        {formatShort(c.lastMessageAt ?? c.createdAt)}
                                    </span>
                                </div>
                                <p className="text-[#8a7d6e] text-[10px] tracking-[0.1em] uppercase truncate mt-0.5">
                                    {c.clotheName ?? "Publicación no disponible"}
                                </p>
                                <div className="flex items-center justify-between gap-2 mt-1">
                                    <p className={`text-xs truncate ${hasUnread ? "text-[#e8d5b0]" : "text-[#6b6258]"}`}>
                                        {preview}
                                    </p>
                                    {hasUnread && (
                                        <span className="flex-shrink-0 min-w-4 h-4 px-1 rounded-full bg-[#c49a6c] text-[#221f1c] text-[9px] font-bold flex items-center justify-center">
                                            {c.unreadCount}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

export default ConversationList;
