import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { QUEUES, useSocketSubscription } from "../modules/socket/socketContext.js";
import { useChat } from "../modules/chat/chatContext.js";
import { API_URL } from "../modules/config.js";
import Spinner from "./Spinner.jsx";

const BASE = `${API_URL}/api`;
const actorUsernameCache = new Map();

const NotificationBell = ({ token }) => {
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState([]);
    const [usernames, setUsernames] = useState({});
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef(null);
    const { activeConversationId } = useChat();
    const activeChatRef = useRef(null);

    // Al abrir un chat, el backend marca su notificación como leída: se refleja también acá.
    const markChatRead = (list, conversationId) =>
        list.map(n => n.link === `/chats/${conversationId}` ? { ...n, already_read: true } : n);

    useEffect(() => {
        activeChatRef.current = activeConversationId;
        if (activeConversationId) {
            setNotifications(prev => markChatRead(prev, activeConversationId));
        }
    }, [activeConversationId]);

    useEffect(() => {
        if (token) fetchNotifications();
    }, [token]);

    const fetchNotifications = async () => {
        try {
            const res = await fetch(`${BASE}/notifications/my-notifications`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (!res.ok) return;
            const data = await res.json();
            // Las más recientes primero (las que llegan en vivo también se agregan arriba).
            data.sort((a, b) => new Date(b.date) - new Date(a.date));
            setNotifications(activeChatRef.current ? markChatRead(data, activeChatRef.current) : data);
            await fetchUsernames(data);
        } catch (e) {
            toast.error("No se pudieron cargar las notificaciones.");
        }
    };

    const fetchUsernames = async (notifs) => {
        const resolved = {};
        const missingIds = [];

        for (const n of notifs) {
            if (n.actorUsername) {
                actorUsernameCache.set(n.actor_id, n.actorUsername);
                resolved[n.actor_id] = n.actorUsername;
            } else if (actorUsernameCache.has(n.actor_id)) {
                resolved[n.actor_id] = actorUsernameCache.get(n.actor_id);
            } else if (!missingIds.includes(n.actor_id)) {
                missingIds.push(n.actor_id);
            }
        }

        if (missingIds.length > 0) {
            const entries = await Promise.all(
                missingIds.map(async (id) => {
                    try {
                        const res = await fetch(`${API_URL}/usuarios/profile/${id}`, {
                            headers: { "Authorization": `Bearer ${token}` }
                        });
                        if (!res.ok) return [id, `usuario #${id}`];
                        const user = await res.json();
                        actorUsernameCache.set(id, user.username);
                        return [id, user.username];
                    } catch {
                        return [id, `usuario #${id}`];
                    }
                })
            );
            for (const [id, name] of entries) {
                resolved[id] = name;
            }
        }

        setUsernames(prev => ({ ...prev, ...resolved }));
    };

    const fetchUsername = async (actorId) => {
        if (actorUsernameCache.has(actorId)) {
            return actorUsernameCache.get(actorId);
        }
        try {
            const res = await fetch(`${API_URL}/usuarios/profile/${actorId}`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (!res.ok) return `usuario #${actorId}`;
            const user = await res.json();
            actorUsernameCache.set(actorId, user.username);
            return user.username;
        } catch {
            return `usuario #${actorId}`;
        }
    };

    // Toast clickeable: lleva directo al chat.
    const showChatToast = (notif, username) => {
        toast.custom((t) => (
            <button
                onClick={() => {
                    toast.dismiss(t.id);
                    openNotification(notif);
                }}
                className={`${t.visible ? "opacity-100" : "opacity-0"} transition-opacity duration-300 flex items-center gap-3 max-w-sm w-full bg-[#221f1c] border border-[#3a3530] border-l-2 border-l-[#c49a6c] shadow-2xl px-4 py-3 text-left`}
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-[#c49a6c] flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h8M8 14h5m-9 6l2.5-3H19a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v14z" />
                </svg>
                <div className="min-w-0">
                    <p className="text-[#e8d5b0] text-xs leading-snug">
                        <span className="text-[#c49a6c] font-medium">@{username}</span> {notif.description}
                    </p>
                    <p className="text-[#6b6258] text-[9px] tracking-[0.2em] uppercase mt-1">Tocá para abrir el chat</p>
                </div>
            </button>
        ), { id: `chat-${notif.id}`, duration: 5000 });
    };

    // Abre a dónde apunta la notificación (ej: el chat) y la marca como leída sin mostrar toast.
    const openNotification = async (notif) => {
        if (!notif.link) return;
        setIsOpen(false);
        navigate(notif.link);
        if (notif.already_read) return;
        setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, already_read: true } : n));
        try {
            await fetch(`${BASE}/notifications/${notif.id}/read`, {
                method: "PATCH",
                headers: { "Authorization": `Bearer ${token}` }
            });
        } catch {
            // No es crítico: al abrir el chat también se marca como leída.
        }
    };

    // Notificaciones en tiempo real. Si ya existe (mismo id, ej: "te envió nuevos mensajes"), se reemplaza.
    useSocketSubscription(QUEUES.NOTIFICATIONS, async (incoming) => {
        // Si el usuario ya está mirando ese chat, la notificación no hace falta (el chat la marca como leída).
        const isOpenChat = incoming.link && incoming.link === `/chats/${activeConversationId}`;
        const notif = isOpenChat ? { ...incoming, already_read: true } : incoming;

        setNotifications(prev => [notif, ...prev.filter(n => n.id !== notif.id)]);

        let username = usernames[notif.actor_id];
        if (!username) {
            username = await fetchUsername(notif.actor_id);
            setUsernames(prev => ({ ...prev, [notif.actor_id]: username }));
        }

        if (!isOpenChat && notif.type === "CHAT_MESSAGE") {
            showChatToast(notif, username);
        }
    });

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleDelete = async (id, e) => {
        e.stopPropagation();
        try {
            const res = await fetch(`${BASE}/notifications/${id}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                setNotifications(prev => prev.filter(n => n.id !== id));
                toast.success("Notificación eliminada.");
            } else {
                toast.error("No se pudo eliminar la notificación.");
            }
        } catch (e) {
            toast.error("Error al eliminar la notificación.");
        }
    };

    const handleMarkRead = async (id, e) => {
        e.stopPropagation();
        try {
            const res = await fetch(`${BASE}/notifications/${id}/read`, {
                method: "PATCH",
                headers: { "Authorization": `Bearer ${token}` }
            });
            if (res.ok) {
                setNotifications(prev =>
                    prev.map(n => n.id === id ? { ...n, already_read: true } : n)
                );
                toast.success("Marcada como leída.");
            } else {
                toast.error("No se pudo marcar como leída.");
            }
        } catch (e) {
            toast.error("Error al marcar como leída.");
        }
    };
    const handleFollow = async (actorId, currentUserId) => {
        try {
            const res = await fetch(`${BASE}/friends/follow`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    followerId: currentUserId,
                    followingId: actorId
                })
            });
            if (res.ok) {
                toast.success("¡Solicitud enviada!");
            } else {
                toast.error("No se pudo seguir al usuario.");
            }
        } catch (e) {
            toast.error("Error al seguir al usuario.");
        }
    };
    const getUserIdFromToken = (token) => {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload.userId;
    };

    const currentUserId = getUserIdFromToken(token);

    const handleAccept = async (notif, e) => {
        e.stopPropagation();
        try {
            const res = await fetch(
                `${BASE}/friends/accept?followerId=${notif.actor_id}&followingId=${notif.user_id}`,
                { method: "POST", headers: { "Authorization": `Bearer ${token}` } }
            );
            if (res.ok) {
                toast.success("Solicitud aceptada.");
                await fetchNotifications(); // recarga para mostrar el FOLLOW_BACK
            } else {
                toast.error("No se pudo aceptar la solicitud.");
            }
        } catch (e) {
            toast.error("Error al aceptar la solicitud.");
        }
    };

    const handleReject = async (notif, e) => {
        e.stopPropagation();
        try {
            const res = await fetch(
                `${BASE}/friends/unfollow?followerId=${notif.actor_id}&followingId=${notif.user_id}`,
                { method: "DELETE", headers: { "Authorization": `Bearer ${token}` } }
            );
            if (res.ok) {
                setNotifications(prev => prev.filter(n => n.id !== notif.id));
                toast.success("Solicitud rechazada.");
            } else {
                toast.error("No se pudo rechazar la solicitud.");
            }
        } catch (e) {
            toast.error("Error al rechazar la solicitud.");
        }
    };

    // --> Acción en curso por notificación ("read-3", "delete-3", ...) para mostrar spinner y evitar doble click
    const [busyKey, setBusyKey] = useState(null);
    const runBusy = (key, fn) => async (e) => {
        e?.stopPropagation();
        if (busyKey) return;
        setBusyKey(key);
        try {
            await fn(e);
        } finally {
            setBusyKey(null);
        }
    };

    const unreadCount = notifications.filter(n => !n.already_read).length;

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="relative p-2 text-[#6b6258] hover:text-[#c49a6c] transition-colors focus:outline-none flex items-center"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 bg-[#c49a6c] text-[#221f1c] text-[9px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center">
                        {unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#221f1c] border border-[#3a3530] rounded shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-2 border-b border-[#3a3530] bg-[#2a2622]">
                        <span className="text-[#e8d5b0] text-[10px] tracking-widest uppercase">Notificaciones</span>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-[#3a3530]">
                        {notifications.length === 0 ? (
                            <div className="p-4 text-center text-[#6b6258] text-[11px] tracking-wide">
                                Sin novedades por ahora
                            </div>
                        ) : (
                            notifications.map((notif) => {
                                const username = usernames[notif.actor_id] || `usuario #${notif.actor_id}`;
                                const isRead = notif.already_read;
                                const isRequest = notif.type === "FOLLOW_REQUEST";

                                return (
                                    <div
                                        key={notif.id}
                                        onClick={() => openNotification(notif)}
                                        className={`p-3 transition-colors flex flex-col gap-2 ${notif.link ? "cursor-pointer" : ""} ${isRead ? "opacity-40 hover:opacity-70" : "hover:bg-[#2a2622]"} ${notif.type === "CHAT_MESSAGE" && !isRead ? "border-l-2 border-[#c49a6c]" : ""}`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="text-zinc-300 text-xs leading-tight flex-1">
                                                <span
                                                    className="font-medium text-[#c49a6c] mr-1 cursor-pointer hover:underline"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        navigate(`/profile/${notif.actor_id}`);
                                                        setIsOpen(false);
                                                    }}
                                                >
                                                 @{username}
                                                </span>
                                                {notif.type === "FOLLOW_REQUEST" ? "quiere seguirte" : notif.description}
                                            </p>
                                            <div className="flex gap-1 flex-shrink-0">
                                                {!isRead && (
                                                    <button
                                                        onClick={runBusy(`read-${notif.id}`, (e) => handleMarkRead(notif.id, e))}
                                                        disabled={busyKey === `read-${notif.id}`}
                                                        className="text-[#4a4540] hover:text-green-400 text-xs px-1"
                                                        title="Marcar como leída"
                                                    >
                                                        {busyKey === `read-${notif.id}` ? <Spinner size={3} color="#c49a6c" /> : "✓"}
                                                    </button>
                                                )}
                                                <button
                                                    onClick={runBusy(`delete-${notif.id}`, (e) => handleDelete(notif.id, e))}
                                                    disabled={busyKey === `delete-${notif.id}`}
                                                    className="text-[#4a4540] hover:text-red-400 text-xs px-1"
                                                    title="Eliminar"
                                                >
                                                    {busyKey === `delete-${notif.id}` ? <Spinner size={3} color="#c49a6c" /> : "✕"}
                                                </button>
                                            </div>
                                        </div>

                                        {isRequest && !isRead && (
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={runBusy(`accept-${notif.id}`, (e) => handleAccept(notif, e))}
                                                    disabled={busyKey === `accept-${notif.id}`}
                                                    className="text-[11px] px-3 py-1 rounded border border-green-600 text-green-400 hover:bg-green-900/30 transition-colors flex items-center gap-1"
                                                >
                                                    {busyKey === `accept-${notif.id}` ? <Spinner size={3} color="#4ade80" /> : "Aceptar"}
                                                </button>
                                                <button
                                                    onClick={runBusy(`reject-${notif.id}`, (e) => handleReject(notif, e))}
                                                    disabled={busyKey === `reject-${notif.id}`}
                                                    className="text-[11px] px-3 py-1 rounded border border-red-700 text-red-400 hover:bg-red-900/30 transition-colors flex items-center gap-1"
                                                >
                                                    {busyKey === `reject-${notif.id}` ? <Spinner size={3} color="#f87171" /> : "Rechazar"}
                                                </button>
                                            </div>
                                        )}
                                        {/* AGREGÁS ESTO */}
                                        {notif.type === "FOLLOW_BACK" && !isRead && (
                                            <div className="flex gap-2">
                                                <button
                                                    onClick={runBusy(`follow-${notif.id}`, () => handleFollow(notif.actor_id, currentUserId))}
                                                    disabled={busyKey === `follow-${notif.id}`}
                                                    className="text-[11px] px-3 py-1 rounded border border-[#c49a6c] text-[#c49a6c] hover:bg-[#c49a6c]/10 transition-colors flex items-center gap-1"
                                                >
                                                    {busyKey === `follow-${notif.id}` ? <Spinner size={3} color="#c49a6c" /> : "Seguir también"}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default NotificationBell;