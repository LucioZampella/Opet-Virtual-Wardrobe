import { API_URL } from "../config.js";

export const PAGE_SIZE = 30;

// Error con el status HTTP y el mensaje del backend sin el prefijo "Error 400: ".
export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

async function request(path, options = {}) {
    const token = localStorage.getItem("token");
    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...options.headers,
        },
    });

    const text = await response.text();
    if (!response.ok) {
        const message = text.replace(/^Error \d+:\s*/, "") || "Ocurrió un error";
        throw new ApiError(response.status, message);
    }
    return text ? JSON.parse(text) : null;
}

export const chatApi = {
    start: (listingId) =>
        request("/api/conversations", { method: "POST", body: JSON.stringify({ listingId }) }),

    list: () => request("/api/conversations"),

    get: (conversationId) => request(`/api/conversations/${conversationId}`),

    messages: (conversationId, beforeId) => {
        const params = new URLSearchParams({ size: PAGE_SIZE });
        if (beforeId) params.set("before", beforeId);
        return request(`/api/conversations/${conversationId}/messages?${params}`);
    },

    send: (conversationId, content) =>
        request(`/api/conversations/${conversationId}/messages`, {
            method: "POST",
            body: JSON.stringify({ content }),
        }),

    markRead: (conversationId) =>
        request(`/api/conversations/${conversationId}/read`, { method: "PATCH" }),
};

// Une listas de mensajes sin duplicados (el emisor recibe su mensaje por REST y por WebSocket).
export function mergeMessages(current, incoming) {
    const byId = new Map(current.map((m) => [m.id, m]));
    incoming.forEach((m) => byId.set(m.id, m));
    return [...byId.values()].sort((a, b) => a.id - b.id);
}
