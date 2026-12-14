import { useEffect, useState } from "react";
import Navbar from "../../components/Navbar.jsx";
import Spinner from "../../components/Spinner.jsx";
import { STATUS } from "../../constants/statusOptions.js";
import Search from "../searching/Search.jsx";
import toast from "react-hot-toast";
import { useAuth } from "../../modules/useAuth.js";
import { useApi } from "../../modules/useApi.js";
import { useNavigate } from "react-router-dom";
import { chatApi } from "../../modules/chat/chatApi.js";
import ImageGallery from "../../components/ImageGallery.jsx";
import { getClotheImages } from "../../utils/clotheImages.js";
import LocationPicker from "../../components/LocationPicker.jsx";
import StoreMap from "../../components/StoreMap.jsx";

const EmptyForm = {
    price: "",
    name: "",
    description: "",
    status: STATUS.ACTIVE,
    latitude: null,
    longitude: null,
};


function Store() {

    const {userId: rawUserId} = useAuth();
    const {apiFetch} = useApi();
    const userId = parseInt(rawUserId);
    const navigate = useNavigate();
    const [contactingId, setContactingId] = useState(null); // publicación para la que se está abriendo el chat
    const [buyingId, setBuyingId] = useState(null); // publicación para la que se está generando el checkout

    const [storeListing, setStoreListing] = useState([]);
    const [myClothes, setMyClothes] = useState([]);
    const [selectedClothe, setSelectedClothe] = useState(null);
    const [showCreateListing, setShowCreateListing] = useState(false);
    const [editingListing, setEditingListing] = useState(null);
    const [form, setForm] = useState(EmptyForm);
    const [loading, setLoading] = useState(false);
    const [isPublishing, setIsPublishing] = useState(false); // <-- estado de carga al publicar
    const [isSavingEdit, setIsSavingEdit] = useState(false); // <-- estado de carga al guardar la edición
    const [deletingId, setDeletingId] = useState(null); // <-- publicación que se está eliminando
    const [showMap, setShowMap] = useState(false);
    const [selectedDetailListing, setSelectedDetailListing] = useState(null);
    const [filters, setFilters] = useState({
        min: 0,
        max: 10000001,
        typeId: "",
        sizeId: "",
        materialId: "",
        fitId: "",
        colorId: [],
        name: "",
        lat: null,
        lng: null,
        radiusKm: 10,
    })

    // Abre (o crea) el chat con el vendedor de la publicación.
    const contactSeller = async (listingId) => {
        setContactingId(listingId);
        try {
            const conversation = await chatApi.start(listingId);
            navigate(`/chats/${conversation.id}`);
        } catch (error) {
            toast.error(error.message || "No se pudo iniciar la conversación");
        } finally {
            setContactingId(null);
        }
    };

    // Genera el checkout de Mercado Pago y redirige al comprador.
    const buyListing = async (listingId) => {
        setBuyingId(listingId);
        try {
            const response = await apiFetch(`/payments/checkout/${listingId}`, { method: "POST" });
            if (!response.ok) {
                throw new Error((await response.text()) || "No se pudo iniciar el pago");
            }
            const { checkoutUrl } = await response.json();
            window.location.href = checkoutUrl;
        } catch (error) {
            toast.error(error.message || "No se pudo iniciar el pago");
            setBuyingId(null);
        }
    };

    const fetchAllListings = async () => {
        setLoading(true);
        try {
            const response = await apiFetch(`/store/home`, { method: "GET" });
            if (response.ok) {
                const data = await response.json();
                setStoreListing(data);
            } else {
                console.error("Error al cargar la tienda: ", response.status);
                toast.error("Error al cargar la tienda, intente mas tarde")
            }
        } catch (error) {
            console.error("Error de conexion: ", error)
            toast.error("error de conexion")
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        fetchAllListings();
    }, []);

    const fetchWithFilters = async (newFilters) => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            const hasCoords = newFilters.lat !== null && newFilters.lng !== null;
            Object.keys(newFilters).forEach(key => {
                if (key === "radiusKm" && !hasCoords) return;
                const value = newFilters[key];
                if (value !== "" && value !== null && value !== undefined) {
                    if (Array.isArray(value)) {
                        value.forEach(v => params.append(key, v));
                    } else {
                        params.append(key, value);
                    }
                }
            });
            const response = await apiFetch(`/store/filter?${params}`, {
                headers: {"Accept": "application/json"}
            });
            if (response.ok) {
                const data = await response.json();
                setStoreListing(data);
                toast.success("Filtro aplicado");
            } else {
                const errorText = await response.text();
                console.error("Error al filtrar:", response.status, errorText);
                toast.error("No se pudo aplicar el filtro");
            }
        } catch (error) {
            console.error("Error al filtrar: ", error);
            toast.error(error?.message || "Error al filtrar");
        } finally {
            setLoading(false);
        }
    }

    const fetchMyClothes = async () => {
        try {
            const response = await apiFetch(`/clothes/my-clothes`);
            if (response.ok) {
                const data = await response.json();
                setMyClothes(data);
            }
        } catch (error) {
            console.error("Error al cargar prendas: ", error);
            toast.error(error)
        }
    };

    const handleFormChange = (e) => {
        const {name, value} = e.target;
        setForm(prev => ({ ...prev, [name]: value }));
    };

    const hasActiveFilters = (f) => {
        return Boolean(
            (f.name && f.name.trim() !== "") ||
            f.typeId !== "" ||
            f.sizeId !== "" ||
            f.materialId !== "" ||
            f.fitId !== "" ||
            (Array.isArray(f.colorId) && f.colorId.length > 0) ||
            Number(f.min) > 0 ||
            Number(f.max) < 10000001 ||
            (f.lat !== null && f.lng !== null)
        );
    };

    const handleFilterChange = (e) => {
        const {name, value} = e.target;
        const newFilters = {...filters, [name]: value};
        setFilters(newFilters);
        if (hasActiveFilters(newFilters)) {
            fetchWithFilters(newFilters);
        } else {
            fetchAllListings()
        }
    }

    const handleSearching = (searchValue) => {
        const newFilters = {...filters, name: searchValue};
        setFilters(newFilters);
        if (hasActiveFilters(newFilters)) {
            fetchWithFilters(newFilters);
        } else {
            fetchAllListings();
        }
    };

    const applyLocationFilter = (lat, lng, radiusKm = filters.radiusKm) => {
        const newFilters = { ...filters, lat, lng, radiusKm: Number(radiusKm) };
        setFilters(newFilters);
        fetchWithFilters(newFilters);
    };

    const handleUseMyLocation = () => {
        if (!navigator.geolocation) {
            toast.error("Tu navegador no soporta geolocalización");
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setShowMap(true);
                applyLocationFilter(pos.coords.latitude, pos.coords.longitude, filters.radiusKm);
            },
            (err) => {
                if (err?.code === 1) {
                    toast.error("Ubicación bloqueada en el navegador. Habilitala junto a la URL o marcá un punto en el mapa.");
                } else {
                    toast.error("No se pudo obtener tu ubicación. Podés marcarla en el mapa.");
                }
                setShowMap(true);
            }
        );
    };

    const handleRadiusChange = (e) => {
        const radiusKm = Number(e.target.value);
        const newFilters = { ...filters, radiusKm };
        setFilters(newFilters);
        if (newFilters.lat !== null && newFilters.lng !== null) {
            fetchWithFilters(newFilters);
        }
    };

    const clearLocationFilter = () => {
        const newFilters = { ...filters, lat: null, lng: null };
        setFilters(newFilters);
        if (hasActiveFilters(newFilters)) {
            fetchWithFilters(newFilters);
        } else {
            fetchAllListings();
        }
    };

    const createStoreListing = async (e) => {
        e.preventDefault();
        setIsPublishing(true); // <-- activa loading
        try {
            const response = await apiFetch(`/store`, {
                method: "POST",
                body: JSON.stringify({
                    clothesId: selectedClothe.id,
                    price: Number(form.price),
                    name: form.name,
                    description: form.description,
                    status: form.status,
                    latitude: form.latitude,
                    longitude: form.longitude,
                })
            });
            if (response.ok) {
                await fetchAllListings();
                toast.success("Venta de prenda creada exitosamente")
                setShowCreateListing(false);
                setSelectedClothe(null);
                setForm(EmptyForm);
            } else {
                const errorMsg = await response.text();
                console.error("No se pudo crear la publicación: ", errorMsg);
                toast.error(errorMsg)
            }
        } catch (error) {
            console.error("Error de conexión con el servidor: ", error)
            toast.error("Error de conexion")
        } finally {
            setIsPublishing(false); // <-- desactiva loading siempre
        }
    };

    const openEditState = (StoreListing) => {
        setEditingListing(StoreListing);
        setForm({
            name: StoreListing.name || "",
            price: StoreListing.price || 0,
            description: StoreListing.description || "",
            status: StoreListing.status || STATUS.ACTIVE,
            latitude: StoreListing.latitude ?? null,
            longitude: StoreListing.longitude ?? null,
        });
    };

    const updateStoreListing = async (e) => {
        e.preventDefault();
        if (isSavingEdit) return;
        setIsSavingEdit(true);
        try {
            const response = await apiFetch(`/store/${editingListing.listingId}`, {
                method: "PUT",
                body: JSON.stringify({
                    name: form.name,
                    price: Number(form.price),
                    description: form.description,
                    status: form.status,
                    latitude: form.latitude,
                    longitude: form.longitude,
                })
            });
            if (response.ok) {
                setStoreListing(prev =>
                    prev.map(l =>
                        l.listingId === editingListing.listingId
                            ? { ...l, ...form, price: Number(form.price) }
                            : l
                    )
                );
                toast.success("Venta actualizada correctamente")
                setEditingListing(null);
                setForm(EmptyForm);
            } else {
                const errorMsg = await response.text();
                console.error("No se pudo editar la prenda: ", errorMsg);
                toast.error(errorMsg)
            }
        } catch (error) {
            console.error("Error de conexion: ", error);
            toast.error("Error de conexión");
        } finally {
            setIsSavingEdit(false);
        }
    };

    const deleteListing = async (listingId) => {
        if (deletingId) return;
        setDeletingId(listingId);
        try {
            const response = await apiFetch(`/store/${listingId}`, { method: "DELETE" });
            if (response.ok) {
                setStoreListing(prev => prev.filter(l => l.listingId !== listingId));
                toast.success("Venta eliminada")
            } else {
                const errorMsg = await response.text();
                console.error("No se pudo eliminar la venta: ", errorMsg);
                toast.error(errorMsg)
            }
        } catch (error) {
            console.error("Error de conexion: ", error);
            toast.error("Error de conexión");
        } finally {
            setDeletingId(null);
        }
    };

    const inputClass = `
        w-full bg-transparent border-b border-[#4a4540]
        text-[#e8d5b0] placeholder-[#6b6258]
        py-3 px-0 text-sm tracking-wide
        outline-none focus:border-[#c49a6c]
        transition-colors duration-300
    `;

    const labelClass = "text-[10px] font-semibold tracking-[0.2em] uppercase text-[#8a7d6e] mb-1 block";

    const selectClass = `
        w-full bg-[#2a2622] border-b border-[#4a4540]
        text-[#e8d5b0] py-3 px-0 text-sm
        outline-none focus:border-[#c49a6c]
        transition-colors duration-300 cursor-pointer
    `;

    return (
        <div className="min-h-screen bg-[#2a2622]">
            <Navbar/>
            <div className="pt-14 pb-16 max-w-2xl mx-auto px-6">

                {/* Header */}
                <div className="flex items-center justify-between py-8">
                    <div>
                        <p className="text-[#6b6258] text-[10px] tracking-[0.3em] uppercase mb-1">Opet</p>
                        <h2 className="text-[#e8d5b0] text-2xl font-light tracking-widest">Tienda</h2>
                        <div className="w-8 h-px bg-[#c49a6c] mt-2"></div>
                    </div>
                    <div className="flex gap-2">
                    <button
                        onClick={() => navigate("/store/purchases")}
                        className="px-4 py-2 border border-[#4a4540] hover:border-[#c49a6c] text-[#8a7d6e] hover:text-[#c49a6c] text-xs tracking-[0.2em] uppercase transition-all duration-300"
                    >
                        Mis compras
                    </button>
                    <button
                        onClick={() => {
                            setShowCreateListing(true);
                            fetchMyClothes();
                        }}
                        className="px-5 py-2 bg-[#c49a6c] hover:bg-[#d4aa7c] text-[#221f1c] text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300"
                    >
                        + Publicar
                    </button>
                    </div>
                </div>

                <Search
                    value={filters.name}
                    onChange={handleSearching}
                    placeholder="BUSCAR..."
                />

                {/* Barra de filtro geográfico y vista mapa */}
                <div className="mt-4 p-3 border border-[#3a3530] bg-[#221f1c] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleUseMyLocation}
                            className="px-3 py-1.5 border border-[#c49a6c] text-[#c49a6c] hover:bg-[#c49a6c] hover:text-[#221f1c] text-[10px] tracking-[0.15em] uppercase transition-all duration-300"
                        >
                            Cerca mío
                        </button>

                        <select
                            value={filters.radiusKm}
                            onChange={handleRadiusChange}
                            className="bg-[#2a2622] border border-[#4a4540] text-[#e8d5b0] px-2 py-1.5 text-[10px] tracking-[0.1em] uppercase outline-none focus:border-[#c49a6c]"
                        >
                            <option value={1}>1 km</option>
                            <option value={5}>5 km</option>
                            <option value={10}>10 km</option>
                            <option value={25}>25 km</option>
                            <option value={50}>50 km</option>
                        </select>

                        {filters.lat !== null && filters.lng !== null && (
                            <button
                                type="button"
                                onClick={clearLocationFilter}
                                className="px-2.5 py-1.5 border border-[#4a4540] text-[#8a7d6e] hover:border-red-900 hover:text-red-400 text-[10px] tracking-[0.1em] uppercase transition-colors"
                            >
                                Limpiar zona
                            </button>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowMap(prev => !prev)}
                        className={`px-3 py-1.5 border text-[10px] tracking-[0.15em] uppercase transition-all duration-300 ${
                            showMap
                                ? "bg-[#c49a6c] border-[#c49a6c] text-[#221f1c] font-semibold"
                                : "border-[#4a4540] text-[#e8d5b0] hover:border-[#c49a6c]"
                        }`}
                    >
                        {showMap ? "Ocultar mapa" : "Ver mapa"}
                    </button>
                </div>

                {showMap && (
                    <div className="mt-4">
                        <StoreMap
                            listings={storeListing}
                            referenceLocation={
                                filters.lat !== null && filters.lng !== null
                                    ? { lat: filters.lat, lng: filters.lng }
                                    : null
                            }
                            radiusKm={filters.radiusKm}
                            onSelectReference={(lat, lng) => applyLocationFilter(lat, lng, filters.radiusKm)}
                            onSelectListing={(listing) => setSelectedDetailListing(listing)}
                        />
                    </div>
                )}

                {loading && <p className="text-[#6b6258] text-xs text-center mt-10 animate-pulse">Cargando...</p>}

                {!loading && storeListing.length === 0 && (
                    <p className="text-[#6b6258] text-xs text-center mt-10">No hay publicaciones todavía.</p>
                )}

                <div className="grid grid-cols-2 gap-4 mt-6">
                    {storeListing.map(listing => (
                        <div key={listing.listingId}
                             className="border border-[#3a3530] bg-[#221f1c] hover:border-[#4a4540] transition-colors duration-300">
                            {/* Todas las fotos de la prenda: carrusel + click para verlas en grande */}
                            <ImageGallery
                                images={getClotheImages(listing.clothe)}
                                alt={listing.clothe?.name}
                                className="aspect-square"
                            />
                            <div className="p-3 flex flex-col gap-1">
                                <p className="text-[#e8d5b0] text-sm tracking-wide">{listing.clothe?.name}</p>
                                <div className="flex items-center justify-between">
                                    <p className="text-[#c49a6c] text-xs tracking-[0.15em]">${listing.price}</p>
                                    {listing.status === "SOLD" && (
                                        <span className="text-[8px] tracking-[0.2em] uppercase px-1.5 py-0.5 border border-[#6b6258] text-[#8a7d6e]">Vendido</span>
                                    )}
                                </div>
                                <p className="text-[#6b6258] text-[10px] leading-relaxed">{listing.description}</p>

                                <button
                                    type="button"
                                    onClick={() => setSelectedDetailListing(listing)}
                                    className="mt-2 py-1.5 border border-[#4a4540] text-[#8a7d6e] hover:border-[#c49a6c] hover:text-[#c49a6c] text-[9px] tracking-[0.2em] uppercase transition-all duration-300"
                                >
                                    Ver detalles
                                </button>

                                {listing.sellerId !== userId && listing.status === "ACTIVE" && (
                                    <button
                                        onClick={() => buyListing(listing.listingId)}
                                        disabled={buyingId !== null}
                                        className="mt-2 py-2 bg-[#c49a6c] hover:bg-[#d4aa7c] text-[#221f1c] font-semibold disabled:opacity-60 disabled:cursor-wait text-[9px] tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center gap-2"
                                    >
                                        {buyingId === listing.listingId ? <><Spinner size={3} /> Redirigiendo...</> : "Comprar"}
                                    </button>
                                )}

                                {listing.sellerId !== userId && listing.status === "ACTIVE" && (
                                    <button
                                        onClick={() => contactSeller(listing.listingId)}
                                        disabled={contactingId === listing.listingId}
                                        className="mt-2 py-2 border border-[#c49a6c] text-[#c49a6c] hover:bg-[#c49a6c] hover:text-[#221f1c] disabled:opacity-60 disabled:cursor-wait text-[9px] tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center gap-2"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h8M8 14h5m-9 6l2.5-3H19a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v14z" />
                                        </svg>
                                        {contactingId === listing.listingId ? <><Spinner size={3} color="#c49a6c" /> Abriendo...</> : "Consultar"}
                                    </button>
                                )}

                                {listing.sellerId === userId && (
                                    <div className="flex gap-2 mt-2">
                                        <button
                                            onClick={() => openEditState(listing)}
                                            className="flex-1 py-2 border border-[#4a4540] hover:border-[#c49a6c] text-[#6b6258] hover:text-[#c49a6c] text-[9px] tracking-[0.15em] uppercase transition-all duration-300"
                                        >
                                            Editar
                                        </button>
                                        <button
                                            onClick={() => deleteListing(listing.listingId)}
                                            disabled={deletingId === listing.listingId}
                                            className="flex-1 py-2 border border-[#4a4540] hover:border-red-900 text-[#4a4540] hover:text-red-700 text-[9px] tracking-[0.15em] uppercase transition-all duration-300 flex items-center justify-center disabled:cursor-wait"
                                        >
                                            {deletingId === listing.listingId ? <Spinner size={3} color="#c49a6c" /> : "Eliminar"}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Nueva Publicación Modal */}
            {showCreateListing && (
                <div className="fixed inset-0 bg-black/70 z-[1200] flex items-center justify-center p-6">
                    <div className="bg-[#221f1c] border border-[#3a3530] w-full max-w-md p-8 max-h-[90vh] overflow-y-auto">
                        <h3 className="text-[#e8d5b0] text-lg font-light tracking-widest mb-1">Nueva publicación</h3>
                        <div className="w-6 h-px bg-[#c49a6c] mb-8"></div>

                        {/* Selector de prendas — estilo OutfitBuilder */}
                        <div>
                            <p className={labelClass}>Seleccioná una prenda</p>
                            <div className="grid grid-cols-4 gap-2 mt-2">
                                {myClothes.map(clothe => {
                                    const isSelected = selectedClothe?.id === clothe.id;
                                    return (
                                        <div
                                            key={clothe.id}
                                            onClick={() => setSelectedClothe(clothe)}
                                            className={`
                                                cursor-pointer border aspect-square overflow-hidden
                                                transition-all duration-300 relative
                                                ${isSelected
                                                ? 'border-[#c49a6c] ring-1 ring-[#c49a6c] brightness-110 scale-95'
                                                : 'border-[#3a3530] hover:border-[#4a4540] opacity-60'}
                                            `}
                                        >
                                            {/* Checkmark dorado cuando está seleccionada */}
                                            {isSelected && (
                                                <div className="absolute inset-0 bg-[#c49a6c]/20 z-10 flex items-center justify-center pointer-events-none">
                                                    <span className="text-[#c49a6c] text-lg">✓</span>
                                                </div>
                                            )}
                                            {clothe.image_url
                                                ? <img src={clothe.image_url} className="w-full h-full object-cover"/>
                                                : <div className="w-full h-full flex items-center justify-center bg-[#2a2622]">
                                                    <span className="text-[#4a4540] text-[8px] text-center px-1">{clothe.name}</span>
                                                </div>
                                            }
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Confirmación de selección */}
                            {selectedClothe && (
                                <div className="mt-3">
                                    <p className="text-[#c49a6c] text-[10px] tracking-[0.15em]">
                                        ✓ {selectedClothe.name} · {getClotheImages(selectedClothe).length} foto(s)
                                    </p>
                                    {/* Vista previa de todas las fotos que se van a publicar */}
                                    <div className="flex gap-1.5 mt-2 overflow-x-auto">
                                        {getClotheImages(selectedClothe).map((url, i) => (
                                            <img key={i} src={url} alt={`${selectedClothe.name} ${i + 1}`}
                                                 className="w-12 h-12 object-cover border border-[#3a3530] flex-shrink-0"/>
                                        ))}
                                    </div>
                                    <p className="text-[#4a4540] text-[9px] tracking-wide mt-1">
                                        Para agregar o cambiar fotos, editá la prenda desde tu ropero.
                                    </p>
                                </div>
                            )}
                        </div>

                        {selectedClothe && (
                            <form onSubmit={createStoreListing} className="flex flex-col gap-6 mt-6">
                                <div>
                                    <label className={labelClass}>Precio</label>
                                    <input
                                        type="number"
                                        name="price"
                                        value={form.price}
                                        onChange={handleFormChange}
                                        placeholder="0"
                                        className={inputClass}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Descripción</label>
                                    <textarea
                                        name="description"
                                        value={form.description}
                                        onChange={handleFormChange}
                                        placeholder="Describí tu prenda..."
                                        rows={3}
                                        className={inputClass + " resize-none"}
                                    />
                                </div>
                                <div>
                                    <label className={labelClass}>Ubicación de la prenda (opcional)</label>
                                    <p className="text-[#6b6258] text-[10px] mb-1">
                                        Hacé clic en el mapa para marcar dónde se encuentra la prenda. Si no elegís una, se usa la de tu perfil.
                                    </p>
                                    <LocationPicker
                                        latitude={form.latitude}
                                        longitude={form.longitude}
                                        setLatitude={(lat) => setForm(prev => ({ ...prev, latitude: lat }))}
                                        setLongitude={(lng) => setForm(prev => ({ ...prev, longitude: lng }))}
                                    />
                                </div>
                                <div className="flex gap-4">
                                    <button
                                        type="submit"
                                        disabled={isPublishing}
                                        className="flex-1 py-3 bg-[#c49a6c] hover:bg-[#d4aa7c] disabled:opacity-60 disabled:cursor-not-allowed text-[#221f1c] text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center gap-2"
                                    >
                                        {isPublishing ? (
                                            <>
                                                <Spinner size={3} />
                                                Publicando...
                                            </>
                                        ) : "Publicar"}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isPublishing}
                                        onClick={() => { setShowCreateListing(false); setSelectedClothe(null); }}
                                        className="flex-1 py-3 border border-[#4a4540] hover:border-[#6b6258] disabled:opacity-40 disabled:cursor-not-allowed text-[#6b6258] text-xs tracking-[0.2em] uppercase transition-all duration-300"
                                    >
                                        Cancelar
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* Editar Publicación Modal */}
            {editingListing && (
                <div className="fixed inset-0 bg-black/70 z-[1200] flex items-center justify-center p-6">
                    <div className="bg-[#221f1c] border border-[#3a3530] w-full max-w-md p-8 max-h-[90vh] overflow-y-auto">
                        <h3 className="text-[#e8d5b0] text-lg font-light tracking-widest mb-1">Editar publicación</h3>
                        <div className="w-6 h-px bg-[#c49a6c] mb-8"></div>

                        <form onSubmit={updateStoreListing} className="flex flex-col gap-6">
                            <div>
                                <label className={labelClass}>Precio</label>
                                <input
                                    type="number"
                                    name="price"
                                    value={form.price}
                                    onChange={handleFormChange}
                                    placeholder="0"
                                    className={inputClass}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Descripción</label>
                                <textarea
                                    name="description"
                                    value={form.description}
                                    onChange={handleFormChange}
                                    rows={3}
                                    className={inputClass + " resize-none"}
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Estado</label>
                                <select
                                    name="status"
                                    value={form.status}
                                    onChange={handleFormChange}
                                    className={selectClass}
                                >
                                    <option value="ACTIVE">Activo</option>
                                    <option value="SOLD">Vendido</option>
                                    <option value="PAUSED">Pausado</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Ubicación</label>
                                <LocationPicker
                                    latitude={form.latitude}
                                    longitude={form.longitude}
                                    setLatitude={(lat) => setForm(prev => ({ ...prev, latitude: lat }))}
                                    setLongitude={(lng) => setForm(prev => ({ ...prev, longitude: lng }))}
                                />
                            </div>
                            <div className="flex gap-4">
                                <button
                                    type="submit"
                                    disabled={isSavingEdit}
                                    className="flex-1 py-3 bg-[#c49a6c] hover:bg-[#d4aa7c] disabled:opacity-60 disabled:cursor-not-allowed text-[#221f1c] text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center gap-2"
                                >
                                    {isSavingEdit ? <Spinner size={3} /> : "Guardar"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditingListing(null)}
                                    className="flex-1 py-3 border border-[#4a4540] hover:border-[#6b6258] text-[#6b6258] text-xs tracking-[0.2em] uppercase transition-all duration-300"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* Detalle de Publicación Modal */}
            {selectedDetailListing && (
                <div
                    className="fixed inset-0 bg-black/70 z-[1200] flex items-center justify-center p-6"
                    onClick={() => setSelectedDetailListing(null)}
                >
                    <div
                        className="bg-[#221f1c] border border-[#3a3530] w-full max-w-md p-6 max-h-[90vh] overflow-y-auto"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between mb-4">
                            <div>
                                <h3 className="text-[#e8d5b0] text-lg font-light tracking-widest">
                                    {selectedDetailListing.clothe?.name || "Prenda"}
                                </h3>
                                <div className="w-6 h-px bg-[#c49a6c] mt-1"></div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedDetailListing(null)}
                                className="text-[#6b6258] hover:text-[#e8d5b0] text-xs tracking-widest uppercase"
                            >
                                ✕
                            </button>
                        </div>

                        <ImageGallery
                            images={getClotheImages(selectedDetailListing.clothe)}
                            alt={selectedDetailListing.clothe?.name}
                            className="aspect-square mb-4"
                        />

                        <p className="text-[#c49a6c] text-base tracking-[0.15em] mb-2">
                            ${selectedDetailListing.price}
                        </p>
                        <p className="text-[#8a7d6e] text-sm leading-relaxed mb-4">
                            {selectedDetailListing.description}
                        </p>

                        {selectedDetailListing.latitude != null && selectedDetailListing.longitude != null && (
                            <p className="text-[#6b6258] text-[10px] tracking-wide mb-4">
                                Ubicación: {selectedDetailListing.latitude.toFixed(4)}, {selectedDetailListing.longitude.toFixed(4)}
                            </p>
                        )}

                        <div className="flex gap-3">
                            {selectedDetailListing.sellerId !== userId && selectedDetailListing.status === "ACTIVE" && (
                                <button
                                    type="button"
                                    onClick={() => buyListing(selectedDetailListing.listingId)}
                                    disabled={buyingId !== null}
                                    className="flex-1 py-3 bg-[#c49a6c] hover:bg-[#d4aa7c] text-[#221f1c] disabled:opacity-60 disabled:cursor-wait text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center gap-2"
                                >
                                    {buyingId === selectedDetailListing.listingId ? <><Spinner size={3} /> Redirigiendo...</> : "Comprar"}
                                </button>
                            )}
                            {selectedDetailListing.sellerId !== userId && selectedDetailListing.status === "ACTIVE" && (
                                <button
                                    type="button"
                                    onClick={() => contactSeller(selectedDetailListing.listingId)}
                                    disabled={contactingId === selectedDetailListing.listingId}
                                    className="flex-1 py-3 border border-[#c49a6c] text-[#c49a6c] hover:bg-[#c49a6c] hover:text-[#221f1c] disabled:opacity-60 disabled:cursor-wait text-xs tracking-[0.2em] uppercase transition-all duration-300 flex items-center justify-center gap-2"
                                >
                                    {contactingId === selectedDetailListing.listingId ? <><Spinner size={3} color="#c49a6c" /> Abriendo...</> : "Consultar"}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setSelectedDetailListing(null)}
                                className="flex-1 py-3 border border-[#4a4540] hover:border-[#6b6258] text-[#6b6258] text-xs tracking-[0.2em] uppercase transition-all duration-300"
                            >
                                Cerrar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Store;