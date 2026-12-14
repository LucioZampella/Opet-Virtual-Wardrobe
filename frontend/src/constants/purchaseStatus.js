// Textos para los estados de una compra (PurchaseStatus del backend).
export const PURCHASE_STATUS = {
    CREATED: { label: "Esperando pago", color: "#8a7d6e" },
    PENDING: { label: "Pago pendiente", color: "#d4b26c" },
    APPROVED: { label: "Aprobada", color: "#7fb07a" },
    REJECTED: { label: "Rechazada", color: "#c0705f" },
    CANCELLED: { label: "Cancelada", color: "#6b6258" },
    REFUND_PENDING: { label: "Devolución en curso", color: "#d4b26c" },
    REFUNDED: { label: "Devuelta", color: "#8a7d6e" },
};

// Estados que todavía pueden cambiar (se consultan de nuevo).
export const UNSETTLED_STATUSES = ["CREATED", "PENDING", "REFUND_PENDING"];
