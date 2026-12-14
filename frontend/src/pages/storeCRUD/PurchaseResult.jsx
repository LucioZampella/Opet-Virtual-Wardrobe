import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "../../components/Navbar.jsx";
import Spinner from "../../components/Spinner.jsx";
import { useApi } from "../../modules/useApi.js";
import { PURCHASE_STATUS, UNSETTLED_STATUSES } from "../../constants/purchaseStatus.js";

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 12;

const MESSAGES = {
    CREATED: "Todavía no recibimos el pago. Si ya pagaste, esperá unos segundos.",
    PENDING: "Tu pago está pendiente de acreditación. Te avisaremos cuando se confirme; mientras tanto la prenda queda reservada.",
    APPROVED: "¡Listo! El pago fue aprobado y la prenda es tuya. Coordiná la entrega con el vendedor por chat.",
    REJECTED: "El pago fue rechazado. Podés intentar de nuevo con otro medio de pago.",
    CANCELLED: "La compra fue cancelada. No se realizó ningún cobro.",
    REFUND_PENDING: "No pudimos completar la compra y estamos devolviéndote el dinero.",
    REFUNDED: "El pago fue devuelto.",
};

// Página a la que vuelve el comprador desde el checkout de Mercado Pago.
// Los parámetros de la URL solo se usan para saber QUÉ compra/pago consultar:
// el estado real siempre lo confirma el backend contra Mercado Pago.
function PurchaseResult() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const { apiFetch } = useApi();

    const [purchase, setPurchase] = useState(null);
    const [error, setError] = useState(null);
    const [polling, setPolling] = useState(false);
    const pollCount = useRef(0);

    const externalReference = params.get("external_reference");
    const rawPaymentId = params.get("payment_id") || params.get("collection_id");
    const paymentId = rawPaymentId && rawPaymentId !== "null" ? rawPaymentId : null;
    const returnedStatus = params.get("status") || params.get("collection_status");

    useEffect(() => {
        if (!externalReference) {
            setError("No encontramos la compra a la que corresponde este pago.");
            return;
        }
        let cancelled = false;
        let timer = null;

        const read = async (response) => {
            if (!response.ok) throw new Error((await response.text()) || "No se pudo consultar la compra");
            return response.json();
        };

        const poll = async () => {
            try {
                const data = await read(await apiFetch(`/payments/purchases/${encodeURIComponent(externalReference)}`));
                if (cancelled) return;
                setPurchase(data);
                pollCount.current += 1;
                if (UNSETTLED_STATUSES.includes(data.status) && pollCount.current < MAX_POLLS) {
                    timer = setTimeout(poll, POLL_INTERVAL_MS);
                } else {
                    setPolling(false);
                }
            } catch (e) {
                if (!cancelled) { setPolling(false); setError(e.message); }
            }
        };

        const start = async () => {
            try {
                let data;
                if (paymentId) {
                    data = await read(await apiFetch(
                        `/payments/purchases/${encodeURIComponent(externalReference)}?paymentId=${encodeURIComponent(paymentId)}`));
                } else if (!returnedStatus || returnedStatus === "null") {
                    // Volvió del checkout sin pagar ("Volver al sitio").
                    data = await read(await apiFetch(
                        `/payments/purchases/${encodeURIComponent(externalReference)}/cancel`, { method: "POST" }));
                } else {
                    data = await read(await apiFetch(`/payments/purchases/${encodeURIComponent(externalReference)}`));
                }
                if (cancelled) return;
                setPurchase(data);
                if (UNSETTLED_STATUSES.includes(data.status)) {
                    setPolling(true);
                    timer = setTimeout(poll, POLL_INTERVAL_MS);
                }
            } catch (e) {
                if (!cancelled) setError(e.message);
            }
        };

        start();
        return () => { cancelled = true; clearTimeout(timer); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [externalReference, paymentId, returnedStatus]);

    const statusInfo = purchase ? PURCHASE_STATUS[purchase.status] : null;

    return (
        <div className="min-h-screen bg-[#2a2622]">
            <Navbar />
            <div className="pt-14 pb-16 max-w-md mx-auto px-6">
                <div className="py-8">
                    <p className="text-[#6b6258] text-[10px] tracking-[0.3em] uppercase mb-1">Tienda</p>
                    <h2 className="text-[#e8d5b0] text-2xl font-light tracking-widest">Tu compra</h2>
                    <div className="w-8 h-px bg-[#c49a6c] mt-2"></div>
                </div>

                <div className="border border-[#3a3530] bg-[#221f1c] p-6 flex flex-col gap-4">
                    {!purchase && !error && (
                        <div className="flex items-center gap-3 text-[#8a7d6e] text-xs">
                            <Spinner color="#c49a6c" /> Verificando el pago con Mercado Pago...
                        </div>
                    )}

                    {error && <p className="text-red-400 text-xs">{error}</p>}

                    {purchase && (
                        <>
                            <div className="flex items-center justify-between">
                                <p className="text-[#e8d5b0] text-sm tracking-wide">{purchase.clotheName}</p>
                                <span className="text-[10px] tracking-[0.15em] uppercase px-2 py-1 border"
                                      style={{ color: statusInfo?.color, borderColor: statusInfo?.color }}>
                                    {statusInfo?.label ?? purchase.status}
                                </span>
                            </div>
                            <p className="text-[#c49a6c] text-xs tracking-[0.15em]">
                                ${purchase.amount} {purchase.currency}
                            </p>
                            <p className="text-[#8a7d6e] text-xs leading-relaxed">{MESSAGES[purchase.status]}</p>
                            {purchase.note && <p className="text-[#6b6258] text-[11px] italic">{purchase.note}</p>}
                            {purchase.paymentId && (
                                <p className="text-[#4a4540] text-[10px] tracking-[0.1em]">
                                    Operación Mercado Pago #{purchase.paymentId}
                                </p>
                            )}
                            {polling && (
                                <div className="flex items-center gap-2 text-[#6b6258] text-[10px]">
                                    <Spinner size={3} color="#6b6258" /> Actualizando estado...
                                </div>
                            )}
                        </>
                    )}

                    <div className="flex gap-3 mt-2">
                        <button
                            type="button"
                            onClick={() => navigate("/store/purchases")}
                            className="flex-1 py-3 border border-[#4a4540] hover:border-[#c49a6c] text-[#8a7d6e] hover:text-[#c49a6c] text-[10px] tracking-[0.2em] uppercase transition-all duration-300"
                        >
                            Mis compras
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate("/store")}
                            className="flex-1 py-3 bg-[#c49a6c] hover:bg-[#d4aa7c] text-[#221f1c] text-[10px] font-semibold tracking-[0.2em] uppercase transition-all duration-300"
                        >
                            Volver a la tienda
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default PurchaseResult;
