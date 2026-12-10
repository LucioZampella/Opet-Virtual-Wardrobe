// URLs del backend. En producción se definen con VITE_API_URL / VITE_WS_URL (archivo .env del frontend).
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";
export const WS_URL = import.meta.env.VITE_WS_URL ?? `${API_URL.replace(/^http/, "ws")}/websocket`;
