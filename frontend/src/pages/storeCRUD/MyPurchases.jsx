import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Navbar from "../../components/Navbar.jsx";
import { useApi } from "../../modules/useApi.js";
import { PURCHASE_STATUS } from "../../constants/purchaseStatus.js";

// Historial de compras y ventas hechas con Mercado Pago.
function MyPurchases() {
    const navigate = useNavigate();
    const { apiFetch } = useApi();
    const [tab, setTab] = useState("purchases");
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            try {
                const response = await apiFetch(tab === "purchases" ? "/payments/my-purchases" : "/payments/my-sales");
                if (!response.ok) throw new Error(await response.text());
                const data = await response.json();
                if (!cancelled) setItems(data);
            } catch (e) {
                if (!cancelled) toast.error(e.message || "No se pudo cargar el historial");
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab]);

    const tabClass = (active) =>
        `flex-1 py-2 text-[10px] tracking-[0.2em] uppercase border transition-all duration-300 ${
            active ? "bg-[#c49a6c] border-[#c49a6c] text-[#221f1c] font-semibold"
                   : "border-[#4a4540] text-[#8a7d6e] hover:border-[#c49a6c]"}`;

    return (
        <div className="min-h-screen bg-[#2a2622]">
            <Navbar />
            <div className="pt-14 pb-16 max-w-2xl mx-auto px-6">
                <div className="flex items-center justify-between py-8">
                    <div>
                        <p className="text-[#6b6258] text-[10px] tracking-[0.3em] uppercase mb-1">Tienda</p>
                        <h2 className="text-[#e8d5b0] text-2xl font-light tracking-widest">Compras y ventas</h2>
                        <div className="w-8 h-px bg-[#c49a6c] mt-2"></div>
                    </div>
                    <button
                        onClick={() => navigate("/store")}
                        className="px-4 py-2 border border-[#4a4540] hover:border-[#c49a6c] text-[#8a7d6e] hover:text-[#c49a6c] text-[10px] tracking-[0.2em] uppercase transition-all duration-300"
                    >
                        Tienda
                    </button>
                </div>

                <div className="flex gap-2 mb-6">
                    <button className={tabClass(tab === "purchases")} onClick={() => setTab("purchases")}>Mis compras</button>
                    <button className={tabClass(tab === "sales")} onClick={() => setTab("sales")}>Mis ventas</button>
                </div>

                {loading && <p className="text-[#6b6258] text-xs text-center mt-10 animate-pulse">Cargando...</p>}
                {!loading && items.length === 0 && (
                    <p className="text-[#6b6258] text-xs text-center mt-10">
                        {tab === "purchases" ? "Todavía no compraste nada." : "Todavía no vendiste nada."}
                    </p>
                )}

                <div className="flex flex-col gap-3">
                    {items.map(p => {
                        const info = PURCHASE_STATUS[p.status];
                        const unsettled = ["CREATED", "PENDING", "REFUND_PENDING"].includes(p.status);
                        return (
                            <div key={p.purchaseId} className="border border-[#3a3530] bg-[#221f1c] p-4 flex flex-col gap-1">
                                <div className="flex items-center justify-between">
                                    <p className="text-[#e8d5b0] text-sm tracking-wide">{p.clotheName}</p>
                                    <span className="text-[9px] tracking-[0.15em] uppercase px-2 py-0.5 border"
                                          style={{ color: info?.color, borderColor: info?.color }}>
                                        {info?.label ?? p.status}
                                    </span>
                                </div>
                                <p className="text-[#c49a6c] text-xs tracking-[0.15em]">${p.amount} {p.currency}</p>
                                <p className="text-[#6b6258] text-[10px]">
                                    {new Date(p.createdAt).toLocaleString()}
                                    {p.paymentId && ` · Operación #${p.paymentId}`}
                                </p>
                                {p.note && <p className="text-[#6b6258] text-[10px] italic">{p.note}</p>}
                                {tab === "purchases" && unsettled && (
                                    <button
                                        onClick={() => navigate(`/store/purchase/result?external_reference=${encodeURIComponent(p.externalReference)}&status=check`)}
                                        className="self-start mt-1 text-[9px] tracking-[0.2em] uppercase text-[#c49a6c] hover:underline"
                                    >
                                        Ver estado
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export default MyPurchases;
