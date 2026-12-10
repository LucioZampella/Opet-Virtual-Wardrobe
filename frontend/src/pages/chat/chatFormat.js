// El backend manda LocalDateTime sin zona horaria ("2026-12-10T09:58:20"): se interpreta como hora local.
export const toDate = (value) => (value ? new Date(value) : null);

const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const yesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return d;
};

export function formatTime(value) {
    const d = toDate(value);
    return d ? d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }) : "";
}

// Para la bandeja: hora si es de hoy, "Ayer", o la fecha corta.
export function formatShort(value) {
    const d = toDate(value);
    if (!d) return "";
    if (sameDay(d, new Date())) return formatTime(value);
    if (sameDay(d, yesterday())) return "Ayer";
    return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

// Separador de día dentro del chat.
export function formatDay(value) {
    const d = toDate(value);
    if (!d) return "";
    if (sameDay(d, new Date())) return "Hoy";
    if (sameDay(d, yesterday())) return "Ayer";
    return d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
}

export function isNewDay(prev, current) {
    if (!prev) return true;
    return !sameDay(toDate(prev.sentAt), toDate(current.sentAt));
}

export const formatPrice = (price) =>
    price == null ? "" : `$${Number(price).toLocaleString("es-AR")}`;
