import { useEffect, useState } from "react";

const arrowClass = `
    absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full
    bg-black/50 hover:bg-black/70 text-[#e8d5b0] text-sm
    flex items-center justify-center transition-all duration-200 z-10
`;

// Visor a pantalla completa con todas las fotos
function Lightbox({ images, startIndex, alt, onClose }) {
    const [index, setIndex] = useState(startIndex);
    const total = images.length;
    const prev = () => setIndex(i => (i - 1 + total) % total);
    const next = () => setIndex(i => (i + 1) % total);

    useEffect(() => {
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowLeft") setIndex(i => (i - 1 + total) % total);
            if (e.key === "ArrowRight") setIndex(i => (i + 1) % total);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [total, onClose]);

    return (
        <div
            className="fixed inset-0 bg-black/90 z-[60] flex flex-col items-center justify-center p-4"
            onClick={onClose}
        >
            <button
                onClick={onClose}
                className="absolute top-4 right-5 text-[#e8d5b0] hover:text-[#c49a6c] text-2xl"
                aria-label="Cerrar"
            >
                ✕
            </button>

            <div className="relative max-w-3xl w-full flex items-center justify-center" onClick={e => e.stopPropagation()}>
                <img
                    src={images[index]}
                    alt={`${alt} ${index + 1}`}
                    className="max-h-[75vh] max-w-full object-contain"
                />
                {total > 1 && (
                    <>
                        <button onClick={prev} className={arrowClass + " left-2 w-10 h-10 text-lg"} aria-label="Anterior">‹</button>
                        <button onClick={next} className={arrowClass + " right-2 w-10 h-10 text-lg"} aria-label="Siguiente">›</button>
                    </>
                )}
            </div>

            {total > 1 && (
                <div className="flex gap-2 mt-4 overflow-x-auto max-w-full" onClick={e => e.stopPropagation()}>
                    {images.map((img, i) => (
                        <img
                            key={i}
                            src={img}
                            alt={`${alt} miniatura ${i + 1}`}
                            onClick={() => setIndex(i)}
                            className={`w-14 h-14 object-cover cursor-pointer border transition-all ${
                                i === index ? "border-[#c49a6c]" : "border-transparent opacity-50 hover:opacity-100"
                            }`}
                        />
                    ))}
                </div>
            )}
            <p className="text-[#8a7d6e] text-[10px] tracking-[0.2em] mt-3">{index + 1} / {total}</p>
        </div>
    );
}

// Carrusel para las tarjetas: flechas, puntos y click para ver en grande
function ImageGallery({ images = [], alt = "", className = "" }) {
    const [rawIndex, setIndex] = useState(0);
    const [open, setOpen] = useState(false);
    const total = images.length;
    const index = rawIndex < total ? rawIndex : 0; // --> por si cambia la cantidad de fotos

    if (total === 0) {
        return (
            <div className={`w-full flex items-center justify-center bg-[#2a2622] ${className}`}>
                <span className="text-[#3a3530] text-xs">Sin imagen</span>
            </div>
        );
    }

    const go = (e, delta) => {
        e.stopPropagation();
        setIndex(i => (i + delta + total) % total);
    };

    return (
        <>
            <div className={`relative w-full overflow-hidden bg-[#2a2622] group ${className}`}>
                <img
                    src={images[index]}
                    alt={alt}
                    onClick={() => setOpen(true)}
                    className="w-full h-full object-cover cursor-zoom-in"
                />

                {total > 1 && (
                    <>
                        <button onClick={e => go(e, -1)} className={arrowClass + " left-1.5"} aria-label="Foto anterior">‹</button>
                        <button onClick={e => go(e, 1)} className={arrowClass + " right-1.5"} aria-label="Foto siguiente">›</button>

                        <span className="absolute top-1.5 right-1.5 bg-black/60 text-[#e8d5b0] text-[9px] tracking-[0.1em] px-1.5 py-0.5">
                            {index + 1}/{total}
                        </span>

                        <div className="absolute bottom-1.5 left-0 right-0 flex justify-center gap-1">
                            {images.map((_, i) => (
                                <span
                                    key={i}
                                    onClick={e => { e.stopPropagation(); setIndex(i); }}
                                    className={`w-1.5 h-1.5 rounded-full cursor-pointer ${
                                        i === index ? "bg-[#c49a6c]" : "bg-white/40"
                                    }`}
                                />
                            ))}
                        </div>
                    </>
                )}
            </div>

            {open && (
                <Lightbox images={images} startIndex={index} alt={alt} onClose={() => setOpen(false)} />
            )}
        </>
    );
}

export default ImageGallery;
