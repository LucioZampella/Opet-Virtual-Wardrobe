import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import Navbar from "../../components/Navbar.jsx";
import Spinner from "../../components/Spinner.jsx";
import ImageGallery from "../../components/ImageGallery.jsx";
import { API_URL } from "../../modules/config.js";
import { QUEUES, useSocketSubscription } from "../../modules/socket/socketContext.js";
import { CLOTHING_TYPES } from "../../constants/clotheOptions.js";
import { TRYON_CATEGORIES, getTryOnCategory, tryOnService } from "./tryOnService.js";

const POLL_MS = 5000; // --> Por si el WebSocket no llega, se consulta el estado cada 5 s

// Elige como máximo una prenda por categoría. Un vestido excluye arriba/abajo y viceversa.
function selectionFromIds(ids, clothes) {
    const selection = {};
    ids.forEach(id => {
        const clothe = clothes.find(c => c.id === id);
        const cat = clothe && getTryOnCategory(clothe.typeId);
        if (!cat || selection[cat]) return;
        if (cat === "DRESS" && (selection.UPPER || selection.LOWER)) return;
        if (cat !== "DRESS" && selection.DRESS) return;
        selection[cat] = clothe.id;
    });
    return selection;
}

function StatusBadge({ status }) {
    const styles = {
        PROCESSING: "text-[#c49a6c] border-[#c49a6c]/40",
        DONE: "text-[#8fb08a] border-[#8fb08a]/40",
        FAILED: "text-red-400 border-red-400/40",
    };
    const labels = { PROCESSING: "Generando", DONE: "Lista", FAILED: "Falló" };
    return (
        <span className={`text-[8px] tracking-[0.2em] uppercase border px-1.5 py-0.5 ${styles[status]}`}>
            {labels[status]}
        </span>
    );
}

function TryOn() {
    const token = localStorage.getItem("token");
    const location = useLocation();

    const [clothes, setClothes] = useState([]);
    const [selection, setSelection] = useState({}); // --> { UPPER: id, LOWER: id, DRESS: id }
    const [personImageUrl, setPersonImageUrl] = useState("");
    const [uploading, setUploading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [history, setHistory] = useState([]);
    const [selectedId, setSelectedId] = useState(null); // --> Prueba que se muestra en grande
    const [loadingClothes, setLoadingClothes] = useState(true);

    // ── Carga inicial ──────────────────────────────────────────────
    const loadHistory = useCallback(async () => {
        try {
            const data = await tryOnService.getMine(token);
            setHistory(data);
            return data;
        } catch (e) {
            toast.error(e.message);
            return [];
        }
    }, [token]);

    useEffect(() => {
        const load = async () => {
            setLoadingClothes(true);
            try {
                const response = await fetch(`${API_URL}/clothes/my-clothes`, {
                    headers: { "Authorization": `Bearer ${token}` },
                });
                if (!response.ok) throw new Error();
                const data = await response.json();
                setClothes(data);
                // Viene desde "Probar este outfit": se preseleccionan sus prendas compatibles
                const preset = location.state?.clotheIds;
                if (Array.isArray(preset) && preset.length > 0) {
                    setSelection(selectionFromIds(preset, data));
                }
            } catch {
                toast.error("No se pudieron cargar tus prendas");
            } finally {
                setLoadingClothes(false);
            }
        };
        load();
        loadHistory().then(data => {
            const last = data.find(t => t.status === "PROCESSING") ?? data[0];
            if (last) setSelectedId(last.id);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Actualizaciones en vivo ────────────────────────────────────
    const upsert = useCallback((tryOn) => {
        setHistory(prev => {
            const exists = prev.some(t => t.id === tryOn.id);
            return exists ? prev.map(t => (t.id === tryOn.id ? tryOn : t)) : [tryOn, ...prev];
        });
    }, []);

    useSocketSubscription(QUEUES.TRYON, (tryOn) => {
        upsert(tryOn);
        if (tryOn.status === "DONE") toast.success("¡Tu prueba virtual está lista!");
        if (tryOn.status === "FAILED") toast.error(tryOn.errorMessage || "La prueba virtual falló");
    });

    const processingIds = useMemo(
        () => history.filter(t => t.status === "PROCESSING").map(t => t.id).join(","),
        [history]
    );

    useEffect(() => {
        if (!processingIds) return undefined;
        const timer = setInterval(() => {
            processingIds.split(",").forEach(id =>
                tryOnService.get(id, token).then(upsert).catch(() => {})
            );
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [processingIds, token, upsert]);

    // ── Acciones ───────────────────────────────────────────────────
    const handlePhoto = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        setUploading(true);
        try {
            setPersonImageUrl(await tryOnService.uploadPhoto(file));
        } catch (err) {
            toast.error(err.message);
        } finally {
            setUploading(false);
        }
    };

    const toggleClothe = (clothe) => {
        const cat = getTryOnCategory(clothe.typeId);
        setSelection(prev => {
            if (prev[cat] === clothe.id) {
                const next = { ...prev };
                delete next[cat];
                return next;
            }
            if (cat === "DRESS") return { DRESS: clothe.id };
            const next = { ...prev, [cat]: clothe.id };
            delete next.DRESS;
            return next;
        });
    };

    const selectedIds = Object.values(selection);
    const hasProcessing = history.some(t => t.status === "PROCESSING");
    const canSubmit = personImageUrl && selectedIds.length > 0 && !submitting && !uploading && !hasProcessing;

    const handleSubmit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        try {
            // Orden: arriba, abajo, vestido (el backend también lo ordena)
            const ids = ["UPPER", "LOWER", "DRESS"].map(k => selection[k]).filter(Boolean);
            const tryOn = await tryOnService.create(personImageUrl, ids, token);
            upsert(tryOn);
            setSelectedId(tryOn.id);
            toast.success("Generando tu prueba… puede tardar hasta un minuto");
        } catch (err) {
            toast.error(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const [deletingId, setDeletingId] = useState(null); // --> prueba que se está borrando

    const handleDelete = async (id) => {
        if (deletingId) return;
        setDeletingId(id);
        try {
            await tryOnService.delete(id, token);
            setHistory(prev => prev.filter(t => t.id !== id));
            if (selectedId === id) setSelectedId(null);
            toast.success("Prueba eliminada");
        } catch (err) {
            toast.error(err.message);
        } finally {
            setDeletingId(null);
        }
    };

    // Fotos usadas antes, para no tener que volver a subirlas
    const previousPhotos = useMemo(
        () => [...new Set(history.map(t => t.personImageUrl))].slice(0, 6),
        [history]
    );

    const selected = history.find(t => t.id === selectedId);
    const typeLabel = (typeId) => CLOTHING_TYPES.find(t => t.id === typeId)?.label ?? "";

    // ── Render ─────────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-[#2a2622]">
            <Navbar />
            <div className="pt-14 pb-24 max-w-2xl mx-auto px-4">

                <div className="py-6 border-b border-[#3a3530]">
                    <h1 className="text-[#e8d5b0] text-xl font-light tracking-widest">Probador virtual</h1>
                    <p className="text-[#6b6258] text-xs tracking-[0.2em] mt-1">
                        Subí una foto tuya y mirá cómo te queda un outfit
                    </p>
                </div>

                {/* Resultado seleccionado */}
                {selected && (
                    <div className="mt-6 bg-[#221f1c] border border-[#3a3530] p-4">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <StatusBadge status={selected.status} />
                                <span className="text-[#6b6258] text-[9px] tracking-[0.15em] uppercase">
                                    {selected.garments.map(g => g.name).join(" + ")}
                                </span>
                            </div>
                            <button
                                onClick={() => setSelectedId(null)}
                                className="text-[#6b6258] hover:text-[#e8d5b0] text-xs"
                                aria-label="Cerrar"
                            >✕</button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <p className="text-[#4a4540] text-[8px] tracking-[0.2em] uppercase mb-1">Antes</p>
                                <ImageGallery images={[selected.personImageUrl]} alt="Tu foto" className="aspect-[3/4]" />
                            </div>
                            <div>
                                <p className="text-[#4a4540] text-[8px] tracking-[0.2em] uppercase mb-1">Después</p>
                                {selected.status === "DONE" && (
                                    <ImageGallery images={[selected.resultImageUrl]} alt="Prueba virtual" className="aspect-[3/4]" />
                                )}
                                {selected.status === "PROCESSING" && (
                                    <div className="aspect-[3/4] bg-[#1a1816] border border-[#3a3530] flex flex-col items-center justify-center gap-3 px-4 text-center">
                                        <Spinner size={6} color="#c49a6c" />
                                        <p className="text-[#c49a6c] text-[10px] tracking-[0.2em] uppercase">
                                            Prenda {Math.min(selected.completedSteps + 1, selected.totalSteps)} de {selected.totalSteps}
                                        </p>
                                        <p className="text-[#6b6258] text-[9px]">Puede tardar hasta un minuto</p>
                                    </div>
                                )}
                                {selected.status === "FAILED" && (
                                    <div className="aspect-[3/4] bg-[#1a1816] border border-red-900/50 flex items-center justify-center px-4 text-center">
                                        <p className="text-red-400 text-[10px] leading-relaxed">{selected.errorMessage}</p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {selected.status === "DONE" && (
                            <a
                                href={selected.resultImageUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block text-center mt-3 text-[#8a7d6e] hover:text-[#c49a6c] text-[9px] tracking-[0.2em] uppercase"
                            >
                                Abrir imagen original
                            </a>
                        )}
                    </div>
                )}

                {/* Paso 1: foto */}
                <section className="mt-8">
                    <h2 className="text-[#c49a6c] text-[10px] tracking-[0.3em] uppercase mb-3">1 · Tu foto</h2>
                    <div className="flex gap-4 items-start">
                        <label className={`w-28 aspect-[3/4] flex-shrink-0 border border-dashed ${personImageUrl ? "border-[#c49a6c]" : "border-[#4a4540]"} hover:border-[#c49a6c] bg-[#1a1816] flex items-center justify-center cursor-pointer overflow-hidden`}>
                            {uploading ? (
                                <Spinner size={5} color="#c49a6c" />
                            ) : personImageUrl ? (
                                <img src={personImageUrl} alt="Tu foto" className="w-full h-full object-cover" />
                            ) : (
                                <span className="text-[#6b6258] text-[9px] tracking-[0.2em] uppercase text-center px-2">+ Subir foto</span>
                            )}
                            <input type="file" accept="image/*" className="hidden" onChange={handlePhoto} disabled={uploading} />
                        </label>
                        <div className="text-[#6b6258] text-[10px] leading-relaxed space-y-1">
                            <p>Para un mejor resultado:</p>
                            <p>· Cuerpo entero, de frente y parado/a</p>
                            <p>· Fondo liso y buena luz</p>
                            <p>· Ropa ajustada o simple</p>
                            {personImageUrl && (
                                <button onClick={() => setPersonImageUrl("")} className="text-[#8a7d6e] hover:text-red-400 text-[9px] tracking-[0.15em] uppercase pt-1">
                                    Quitar foto
                                </button>
                            )}
                        </div>
                    </div>

                    {previousPhotos.length > 0 && (
                        <div className="mt-3">
                            <p className="text-[#4a4540] text-[8px] tracking-[0.2em] uppercase mb-1.5">O usá una foto anterior</p>
                            <div className="flex gap-2">
                                {previousPhotos.map(url => (
                                    <img
                                        key={url}
                                        src={url}
                                        alt="Foto anterior"
                                        onClick={() => setPersonImageUrl(url)}
                                        className={`w-10 h-14 object-cover cursor-pointer border ${personImageUrl === url ? "border-[#c49a6c]" : "border-[#3a3530] opacity-60 hover:opacity-100"}`}
                                    />
                                ))}
                            </div>
                        </div>
                    )}
                </section>

                {/* Paso 2: prendas */}
                <section className="mt-8">
                    <h2 className="text-[#c49a6c] text-[10px] tracking-[0.3em] uppercase mb-1">2 · Tus prendas</h2>
                    <p className="text-[#6b6258] text-[10px] mb-3">
                        Elegí una prenda de arriba y una de abajo, o un vestido. Calzado y accesorios no se pueden probar.
                    </p>

                    {loadingClothes && <p className="text-[#6b6258] text-xs animate-pulse tracking-[0.3em] uppercase">Cargando…</p>}

                    {!loadingClothes && TRYON_CATEGORIES.map(cat => {
                        const items = clothes.filter(c => getTryOnCategory(c.typeId) === cat.key);
                        return (
                            <div key={cat.key} className="mb-4">
                                <p className="text-[#8a7d6e] text-[9px] tracking-[0.2em] uppercase mb-1.5">{cat.label}</p>
                                {items.length === 0 ? (
                                    <p className="text-[#4a4540] text-[10px]">No tenés prendas de este tipo</p>
                                ) : (
                                    <div className="flex gap-2 overflow-x-auto pb-1">
                                        {items.map(c => {
                                            const isSelected = selection[cat.key] === c.id;
                                            return (
                                                <button
                                                    key={c.id}
                                                    type="button"
                                                    onClick={() => toggleClothe(c)}
                                                    className={`w-20 flex-shrink-0 text-left border transition-all ${isSelected ? "border-[#c49a6c]" : "border-[#3a3530] hover:border-[#4a4540]"}`}
                                                >
                                                    <img src={c.image_url} alt={c.name} className="w-full aspect-square object-cover bg-[#1a1816]" />
                                                    <p className={`text-[9px] truncate px-1 py-0.5 ${isSelected ? "text-[#c49a6c]" : "text-[#8a7d6e]"}`}>{c.name}</p>
                                                    <p className="text-[#4a4540] text-[8px] truncate px-1 pb-1">{typeLabel(c.typeId)}</p>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </section>

                {/* Paso 3: generar */}
                <button
                    onClick={handleSubmit}
                    disabled={!canSubmit}
                    className="w-full mt-4 py-3 border border-[#c49a6c] text-[#c49a6c] hover:bg-[#c49a6c] hover:text-[#221f1c] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#c49a6c] text-[10px] tracking-[0.3em] uppercase transition-all flex items-center justify-center gap-2"
                >
                    {submitting && <Spinner size={4} color="#c49a6c" />}
                    {hasProcessing ? "Hay una prueba generándose…" : "Probarme el outfit"}
                </button>

                {/* Historial */}
                {history.length > 0 && (
                    <section className="mt-10">
                        <h2 className="text-[#c49a6c] text-[10px] tracking-[0.3em] uppercase mb-3">Mis pruebas</h2>
                        <div className="grid grid-cols-3 gap-3">
                            {history.map(t => (
                                <div key={t.id} className={`bg-[#221f1c] border ${selectedId === t.id ? "border-[#c49a6c]" : "border-[#3a3530]"}`}>
                                    <button onClick={() => setSelectedId(t.id)} className="block w-full aspect-[3/4] bg-[#1a1816] overflow-hidden">
                                        {t.status === "DONE" ? (
                                            <img src={t.resultImageUrl} alt="Prueba" className="w-full h-full object-cover" />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center">
                                                {t.status === "PROCESSING"
                                                    ? <Spinner size={5} color="#c49a6c" />
                                                    : <span className="text-red-400 text-[9px] tracking-[0.2em] uppercase">Falló</span>}
                                            </div>
                                        )}
                                    </button>
                                    <div className="p-1.5 flex items-center justify-between gap-1">
                                        <span className="text-[#6b6258] text-[8px] truncate">
                                            {new Date(t.createdAt).toLocaleDateString()}
                                        </span>
                                        {t.status !== "PROCESSING" && (
                                            <button
                                                onClick={() => handleDelete(t.id)}
                                                disabled={deletingId === t.id}
                                                className="text-[#4a4540] hover:text-red-500 text-[8px] tracking-[0.15em] uppercase flex items-center disabled:cursor-wait"
                                            >
                                                {deletingId === t.id ? <Spinner size={3} color="#c49a6c" /> : "Borrar"}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </div>
    );
}

export default TryOn;
