import {useEffect, useState} from "react";
import Navbar from "../../components/Navbar.jsx";
import FilterSelect from "../../constants/FilterSelect";
const CLOUDINARY_CLOUD_NAME = "ducp0gbgq";
const CLOUDINARY_UPLOAD_PRESET = "opet_clothes";
import { CLOTHING_TYPES, COLORS, SIZES, FITS, MATERIALS } from "../../constants/clotheOptions.js";
import { FAQ_QUESTIONS } from "../../constants/faqOptions.js";
import toast from "react-hot-toast";
import Spinner from "../../components/Spinner.jsx";
import { API_URL } from "../../modules/config.js";
import ImageGallery from "../../components/ImageGallery.jsx";
import { getClotheImages } from "../../utils/clotheImages.js";

const MAX_IMAGES = 10;

const EmptyForm = {
    name:       "", // --> Por defecto arrancan vacios
    typeId:     "",
    sizeId:     "",
    materialId: "",
    fitId:      "",
    colorIds: [],
    image_url:  "",
    images:     [], // --> Todas las fotos; la primera es la portada
    preferenceLevel: 50,
};



function Wardrobe() {
    const [clothes, setClothes] = useState([]);
    const [showCreateState, setShowCreateState] = useState(false); // --> Con esto se define si el "creador de prendas" esta abierto o no
    const [editingClothe, setEditingClothe] = useState(null); // --> Null significa que no esta siendo editada
    const [filters, setFilters] = useState({
        typeId:     "", // --> Si es un string vacio, no filtra por nada, por eso se inicializa asi
        sizeId:     "",
        materialId: "",
        fitId:      "",
        colorIds: [],
        preferenceLevel: "",
    });

    const [form, setForm] = useState(EmptyForm);
    const token = localStorage.getItem("token");
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);

    const [isCreating, setIsCreating] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);
    const [deletingIds, setDeletingIds] = useState({});

    const [showChat, setShowChat] = useState(false);
    const [chatHistory, setChatHistory] = useState([]);
    const [currentChatId, setCurrentChatId] = useState(null);
    const [chatInput, setChatInput] = useState("");
    const [chatLoading, setChatLoading] = useState(false);


    const fetchClothes = async () => { // --> Trae todas las prendas del usuario loggeado
        setLoading(true);
        try {
            const response = await fetch(`${API_URL}/clothes/my-clothes`, {
                headers: {
                    "Authorization": `Bearer ${token}`
                    // No hace falta "Content-Type" en un GET porque no mandamos body
                }
            });

            if (response.ok) {
                const data = await response.json();
                setClothes(data);
            } else {
                console.error("Error al cargar prendas:", response.status);
                toast.error("No se cargaron todas las prendas")
            }
        } catch (error) {
            console.error("Error de conexión:", error);
        } finally {
            setLoading(false);
        }
};

    useEffect(() => {
        fetchClothes();
        loadChatHistory();
    }, []);

    const fetchWithFilters = async (newFilters) => { // --> Trae todas las prendas pero ahora con filtros especificos
        setLoading(true);
        try {
            const params = new URLSearchParams(); // --> URLSearchParams arma la cadena "?typeId=1&sizeId=3" automáticamente
            Object.entries(newFilters).forEach(([key, value]) => {
                if (value !== null && value !== undefined && value !== "") {
                    if (Array.isArray(value)) {
                        value.forEach(v => params.append(key, v));
                    } else {
                        params.append(key, value);
                    }
                }
            });

            const url = `${API_URL}/clothes/filter?${params.toString()}`;
            console.log("URL QUE ESTOY MANDANDO AL BACKEND:", url); // <--- ESTO ES LO QUE NECESITO VER

            const response = await fetch(`${API_URL}/clothes/filter?${params.toString()}`, {
                headers: { "Authorization": `Bearer ${token}` }
            });

            if (response.ok) {
                const data = await response.json();
                toast.success("Filtro aplicado")
                setClothes(data);
            }
        } catch (error) {
            console.error("Error al filtrar:", error);
            toast.error("Error al filtrar prendas")
        } finally {
            setLoading(false);
        }
    };

    const uploadImageToCloudinary = async (file) => { // --> Sube la imagen y guarda la url a esa imagne
        const data = new FormData();
        data.append("file", file);
        data.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

        const response = await fetch(
            `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
            { method: "POST", body: data }
        );
        const result = await response.json();
        return result.secure_url;
    };

    const handleImageChange = async (e) => { // --> Sube una o varias fotos y las agrega a la prenda
        const files = Array.from(e.target.files || []);
        e.target.value = ""; // --> Permite volver a elegir el mismo archivo
        if (files.length === 0) return;

        const disponibles = MAX_IMAGES - form.images.length;
        if (disponibles <= 0) {
            toast.error(`Máximo ${MAX_IMAGES} fotos por prenda`);
            return;
        }
        if (files.length > disponibles) {
            toast.error(`Solo se agregarán ${disponibles} foto(s), el máximo es ${MAX_IMAGES}`);
        }

        setUploading(true);
        try {
            const results = await Promise.allSettled(
                files.slice(0, disponibles).map(uploadImageToCloudinary)
            );
            const urls = results
                .filter(r => r.status === "fulfilled" && r.value)
                .map(r => r.value);
            if (urls.length < results.length) {
                toast.error("Algunas fotos no se pudieron subir");
            }
            setForm(prev => {
                const images = [...prev.images, ...urls];
                return { ...prev, images, image_url: images[0] || "" };
            });
        } catch (error) {
            console.error("Error al subir la imagen: ", error);
            toast.error("Error al subir las fotos");
        } finally {
            setUploading(false);
        }
    };

    const removeImage = (index) => { // --> Quita una foto de la prenda
        setForm(prev => {
            const images = prev.images.filter((_, i) => i !== index);
            return { ...prev, images, image_url: images[0] || "" };
        });
    };

    const makeCoverImage = (index) => { // --> Pone una foto como portada (la primera)
        setForm(prev => {
            const images = [prev.images[index], ...prev.images.filter((_, i) => i !== index)];
            return { ...prev, images, image_url: images[0] };
        });
    };

    const handleFormChange = (e) => { // --> Maneja los cambios en los atributos de la ropa
        const { name, value } = e.target;
        setForm(prev => ({
            ...prev,
            [name]: value
        }));
    };
    // funcione que controla los botones de colores
    const toggleColor = (id) => {
        setForm(prev => {
            const currentIds = prev.colorIds || [];
            const newIds = currentIds.includes(id)
                ? currentIds.filter(cId => cId !== id)
                : [...currentIds, id];
            return { ...prev, colorIds: newIds };
        });
    };

    const handleFilterChange = (name, newValue) => {
        let selectedValue;

        if (name === "colorIds") {
            selectedValue = Array.isArray(newValue) ? newValue : [];
        } else {
            selectedValue = newValue ? newValue.id : "";
        }

        const newFilters = { ...filters, [name]: selectedValue };
        setFilters(newFilters);

        const hayAlgunFiltro = Object.values(newFilters).some(v => v !== "" && v !== undefined);

        if (hayAlgunFiltro) {
            fetchWithFilters(newFilters);
        } else {
            fetchClothes();
        }
    };

    const createClothe = async (e) => { // --> Crea una prenda tras un submit
        e.preventDefault();

        if (isCreating) return;

        if (form.images.length === 0) {
            toast.error("Primero subí al menos una foto de la prenda");
            return;
        }

        setIsCreating(true)

        try {
            const response = await fetch(`${API_URL}/clothes`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    name:       form.name,
                    image_url:  form.images[0],
                    images:     form.images,
                    typeId:     Number(form.typeId),
                    sizeId:     Number(form.sizeId),
                    materialId: Number(form.materialId),
                    fitId:      Number(form.fitId),
                    colorIds: form.colorIds,
                    preferenceLevel: Number(form.preferenceLevel),
                })
            });

            if (response.ok) {
                await fetchClothes();
                toast.success("Creaste la prenda!")
                setShowCreateState(false);
                setForm(EmptyForm);
            } else {
                const errorMsg = await response.text();
                console.error("Error al crear la prenda: " + errorMsg);
                toast.error(errorMsg)
            }
        } catch (error) {
            console.error("Error de conexión con el servidor: ", error);
        } finally {
            setIsCreating(false);
        }
    };

    const openEditState = (clothe) => { // --> Abre el estado de creacion de una prenda para el usuario
        setEditingClothe(clothe);
        setForm({
            name:       clothe.name       || "",
            image_url:  clothe.image_url  || "",
            images:     [...getClotheImages(clothe)],
            typeId:     clothe.typeId     || 0,
            sizeId:     clothe.sizeId     || 0,
            materialId: clothe.materialId || 0,
            fitId:      clothe.fitId      || 0,
            colorIds:  clothe.colorIds ? clothe.colorIds.map(c => typeof c === 'object' ? c.id : c) : [],
            preferenceLevel: clothe.preferenceLevel || 50,
        });
    };

    const updateClothe = async (e) => { // --> Guarda el edit que el usuario hizo a la prenda
        e.preventDefault();
        if (isUpdating) return;

        if (form.images.length === 0) {
            toast.error("La prenda debe tener al menos una foto");
            return;
        }

        setIsUpdating(true);

        try {
            const response = await fetch(`${API_URL}/clothes/${editingClothe.id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    name:       form.name,
                    image_url:  form.images[0],
                    images:     form.images,
                    typeId:     Number(form.typeId),
                    sizeId:     Number(form.sizeId),
                    materialId: Number(form.materialId),
                    fitId:      Number(form.fitId),
                    colorIds: form.colorIds,
                    preferenceLevel: Number(form.preferenceLevel),
                })
            });

            if (response.ok) {
                setClothes(prev =>
                        prev.map(c =>
                            c.id === editingClothe.id
                                ? { ...c, ...form }
                                : c
                        )
                    );
                toast.success("Actualizaste la prenda")
                setEditingClothe(null);
                setForm(EmptyForm);
            } else {
                const errorMsg = await response.text();
                console.error("Error al actualizar: " + errorMsg);
                toast.error(errorMsg)
            }
        } catch (error) {
            console.error("Error de conexión: ", error);
        } finally {
            setIsUpdating(false);
        }
    };

    const deleteClothe = async (id) => { // --> Borra la prenda seleccionada por el usuario

        if (deletingIds[id]) return;

        setDeletingIds(prev => ({ ...prev, [id]: true }));

        try {
            const response = await fetch(`${API_URL}/clothes/${id}`, {
                method: "DELETE",
                headers: { "Authorization": `Bearer ${token}` }
            });

            if (response.ok) {
                setClothes(prev => prev.filter(c => c.id !== id)); // --> Un nuevo array de prendas sin la que acabamos de borrar
                toast.success("Eliminaste la prenda")
            } else {
                const errorMsg = await response.text();
                console.error("Error al eliminar: " + errorMsg);
                toast.error(errorMsg)
            }
        } catch (error) {
            toast.error("Error de conexión");
            console.error(error);
        } finally {
            setDeletingIds(prev => ({ ...prev, [id]: false }));
        }
    };

    const getLabelById = (lista, id) => { // --> Al filtrar por una categoria, en vez de mostrar el id muestra su label (en vez de 1, muestra remera)
        const item = lista.find(i => i.id === id);
        return item ? item.label : "—";
    };

    const loadChatHistory = () => {
        const saved = localStorage.getItem("chatHistory");
        if (saved) {
            const history = JSON.parse(saved);
            setChatHistory(history);
            if (history.length > 0 && !currentChatId) {
                setCurrentChatId(history[0].id);
            }
        } else {
            createNewChat();
        }
    };

    const saveChatHistory = (newHistory) => {
        localStorage.setItem("chatHistory", JSON.stringify(newHistory));
        setChatHistory(newHistory);
    };

    const createNewChat = () => {
        const newChat = {
            id: Date.now(),
            title: "Nuevo chat",
            messages: [],
            createdAt: new Date().toISOString()
        };
        const newHistory = [newChat, ...chatHistory];
        saveChatHistory(newHistory);
        setCurrentChatId(newChat.id);
    };

    const getCurrentChat = () => {
        return chatHistory.find(chat => chat.id === currentChatId);
    };

    const updateCurrentChat = (messages) => {
        const newHistory = chatHistory.map(chat => 
            chat.id === currentChatId 
                ? { ...chat, messages, title: messages[0]?.text?.substring(0, 30) + "..." || "Sin título" }
                : chat
        );
        saveChatHistory(newHistory);
    };

    const deleteChat = (chatId) => {
        const newHistory = chatHistory.filter(chat => chat.id !== chatId);
        saveChatHistory(newHistory);
        if (currentChatId === chatId) {
            if (newHistory.length > 0) {
                setCurrentChatId(newHistory[0].id);
            } else {
                createNewChat();
            }
        }
    };

    const sendChatMessage = async () => {
        if (!chatInput.trim()) return;
        sendChatMessageWithText(chatInput.trim());
    };

    const sendChatMessageWithText = async (userMessage) => {
        setChatInput("");
        
        const currentChat = getCurrentChat();
        const updatedMessages = [...currentChat.messages, { role: "user", text: userMessage }];
        updateCurrentChat(updatedMessages);
        
        setChatLoading(true);

        const obtenerCoordenadas = () => {
            return new Promise((resolve) => {
                if (navigator.geolocation) {
                    navigator.geolocation.getCurrentPosition(
                        (position) => {
                            resolve({
                                lat: position.coords.latitude,
                                lon: position.coords.longitude
                            });
                        },
                        (error) => {
                            console.error("Permiso de GPS denegado, usando coordenadas por defecto.", error);
                            resolve({ lat: -34.6037, lon: -58.3816 });
                        }
                    );
                } else {
                    console.error("El navegador no soporta geolocalización.");
                    resolve({ lat: -34.6037, lon: -58.3816 });
                }
            });
        };

        try {
            const { lat, lon } = await obtenerCoordenadas();

            const response = await fetch(`${API_URL}/api/gemini/recommendation`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`
                },
                body: JSON.stringify({
                    input: userMessage,
                    lat: lat,
                    lon: lon
                })
            });

            if (response.ok) {
                const data = await response.json();
                const finalMessages = [...updatedMessages, {
                    role: "assistant",
                    text: data.recommendation,
                    clothes: data.clothes
                }];
                updateCurrentChat(finalMessages);
            } else {
                toast.error("Error al contactar al groq");
            }
        } catch (error) {
            toast.error("Error de conexión: " + error);
        } finally {
            setChatLoading(false);
        }
    };

    const ClotheLink = ({ clotheId, clotheName, onNavigate }) => (
        <span
            onClick={() => onNavigate(clotheId)}
            className="text-[#6ba3d4] underline cursor-pointer hover:text-[#7ab5e8] transition-colors"
            role="button"
            tabIndex="0"
        >
        {clotheName}
    </span>
    );

    const handleClotheClick = (clotheId) => {
        setShowChat(false);
        const element = document.getElementById(`clothe-${clotheId}`);
        if (element) {
            element.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    };

    const renderClotheLinks = (text, clothes, onNavigate) => {
        if (!clothes || clothes.length === 0) {
            return text;
        }

        let parts = [text];
        clothes.forEach(clothe => {
            parts = parts.flatMap(part => {
                if (typeof part === 'string') {
                    const regex = new RegExp(`(${clothe.name})`, 'gi');

                    if (!regex.test(part)) {
                        return part;
                    }

                    const regex2 = new RegExp(`(${clothe.name})`, 'gi');

                    return part.split(regex2).map((substring, i) => {
                        if (i % 2 === 1) {
                            return (
                                <ClotheLink
                                    key={`${clothe.id}-${i}`}
                                    clotheId={clothe.id}
                                    clotheName={clothe.name}
                                    onNavigate={onNavigate}
                                />
                            );
                        }
                        return substring;
                    });
                }
                return part;
            });
        });

        return parts;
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


    // Campo de fotos compartido por los modales de crear y editar
    const renderPhotosField = () => (
        <div>
            <label className={labelClass}>
                Fotos de la prenda ({form.images.length}/{MAX_IMAGES})
            </label>

            {form.images.length > 0 && (
                <div className="grid grid-cols-3 gap-2 mb-3">
                    {form.images.map((url, i) => (
                        <div key={`${url}-${i}`} className="relative aspect-square border border-[#3a3530] group">
                            <img src={url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />

                            {i === 0 ? (
                                <span className="absolute bottom-0 left-0 right-0 bg-[#c49a6c] text-[#221f1c] text-[8px] font-semibold tracking-[0.15em] uppercase text-center py-0.5">
                                    Portada
                                </span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => makeCoverImage(i)}
                                    className="absolute bottom-0 left-0 right-0 bg-black/60 hover:bg-black/80 text-[#e8d5b0] text-[8px] tracking-[0.15em] uppercase text-center py-0.5 transition-colors"
                                >
                                    Hacer portada
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => removeImage(i)}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-red-800 text-[#e8d5b0] text-[10px] flex items-center justify-center transition-colors"
                                aria-label="Quitar foto"
                            >
                                ✕
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Input de archivo --> permite elegir varias fotos a la vez */}
            {form.images.length < MAX_IMAGES && (
                <label className={`
                    flex items-center justify-center gap-2 w-full py-3 border border-dashed border-[#4a4540]
                    text-[#8a7d6e] text-[10px] tracking-[0.2em] uppercase transition-all duration-300
                    ${uploading ? "opacity-50 cursor-wait" : "cursor-pointer hover:border-[#c49a6c] hover:text-[#c49a6c]"}
                `}>
                    {uploading ? <><Spinner color="#c49a6c" /> Subiendo...</> : (form.images.length === 0 ? "+ Subir fotos" : "+ Agregar más fotos")}
                    <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImageChange}
                        disabled={uploading}
                        className="hidden"
                    />
                </label>
            )}
            <p className="text-[#4a4540] text-[9px] tracking-wide mt-1">
                La portada es la que se usa en outfits y publicaciones. Podés seleccionar varias fotos a la vez.
            </p>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#2a2622]">
            <Navbar />

            <div className="pt-14 pb-20 max-w-2xl mx-auto px-4">
                <div className="flex items-center justify-between py-6 border-b border-[#3a3530]">
                    <div>
                        <h1 className="text-[#e8d5b0] text-xl font-light tracking-widest">Mi Ropero</h1>
                        {/* Muestra la cantidad de prendas cargadas */}
                        <p className="text-[#6b6258] text-xs tracking-[0.2em] mt-1">
                            {clothes.length} {clothes.length === 1 ? "prenda" : "prendas"}
                        </p>
                    </div>

                    {/* Botón para abrir el estado de creación */}
                    <button
                        onClick={() => {
                            setForm(EmptyForm);
                            setShowCreateState(true);
                        }}
                        className="
                            px-5 py-2 border border-[#4a4540]
                            hover:border-[#c49a6c] hover:text-[#c49a6c]
                            text-[#8a7d6e] text-[10px] tracking-[0.2em] uppercase
                            transition-all duration-300
                        "
                    >
                        + Agregar prenda
                    </button>
                </div>


                {/* Filtros, los cuales solo se muestran con 1 prenda o mas*/}

                {/* ==================== SECCIÓN DE FILTROS ACTUALIZADA ==================== */}
                {(clothes.length > 0 || Object.values(filters).some(v => v !== "" && !(Array.isArray(v) && v.length === 0))) && (
                    <>
                        {/* Contenedor con la misma estética flex de SearchFeed */}
                        <div className="flex flex-wrap gap-2 pb-4">
                            <FilterSelect
                                label="Tipo"
                                options={CLOTHING_TYPES}
                                value={CLOTHING_TYPES.find(t => t.id === parseInt(filters.typeId)) || null}
                                onChange={(val) => handleFilterChange("typeId", val)}
                            />
                            <FilterSelect
                                label="Talle"
                                options={SIZES}
                                value={SIZES.find(s => s.id === parseInt(filters.sizeId)) || null}
                                onChange={(val) => handleFilterChange("sizeId", val)}
                            />
                            <FilterSelect
                                label="Material"
                                options={MATERIALS}
                                value={MATERIALS.find(m => m.id === parseInt(filters.materialId)) || null}
                                onChange={(val) => handleFilterChange("materialId", val)}
                            />
                            <FilterSelect
                                label="Fit"
                                options={FITS}
                                value={FITS.find(f => f.id === parseInt(filters.fitId)) || null}
                                onChange={(val) => handleFilterChange("fitId", val)}
                            />
                            <FilterSelect
                                label="Colores"
                                options={COLORS}
                                multiple={true}
                                value={COLORS.filter(c => filters.colorIds.includes(c.id)) || []}
                                onChange={(selectedValues) => {
                                    const ids = Array.isArray(selectedValues) ? selectedValues.map(o => o.id) : [];
                                    handleFilterChange("colorIds", ids);
                                }}
                            />
                        </div>

                        {/* Botón para limpiar filtros idéntico al de SearchFeed */}
                        {Object.values(filters).some(v => v !== "" && !(Array.isArray(v) && v.length === 0)) && (
                            <div className="flex justify-end mb-4">
                                <button
                                    onClick={() => {
                                        const cleared = {
                                            typeId: "",
                                            sizeId: "",
                                            materialId: "",
                                            fitId: "",
                                            colorIds: [],
                                            preferenceLevel: "",
                                        };
                                        setFilters(cleared);
                                        fetchClothes(); // Restablece el ropero completo
                                    }}
                                    className="text-[9px] tracking-[0.2em] uppercase text-[#6b6258] border border-[#3a3530] px-3 py-1 hover:border-red-900 hover:text-red-700 transition-all duration-300"
                                >
                                    × Limpiar filtros
                                </button>
                            </div>
                        )}
                    </>
                )}
                {/* ======================================================================== */}

                {loading && (
                    <div className="flex justify-center py-16">
                        <p className="text-[#6b6258] text-xs tracking-[0.3em] uppercase animate-pulse">
                            Cargando ropero...
                        </p>
                    </div>
                )}

                {/* Se muestra cuando no hay prendas :( */}
                {!loading && clothes.length === 0 && (
                    <div className="flex flex-col items-center py-20 gap-4">
                        <p className="text-[#6b6258] text-xs tracking-[0.3em] uppercase">
                            Tu ropero está vacío
                        </p>
                        <p className="text-[#4a4540] text-xs tracking-wide">
                            Agregá tu primera prenda con el botón de arriba
                        </p>
                    </div>
                )}


                {/* Cuanto tenemos prendas */}
                {!loading && clothes.length > 0 && (
                    <div className="grid grid-cols-2 gap-4 pt-4">
                        {/* clothes.map() recorre el array y genera una "tarjeta" (no se como describirlo) por prenda */}
                        {clothes.map(clothe => (
                            <div
                                key={clothe.id}
                                id={`clothe-${clothe.id}`}
                                className="
                                    bg-[#221f1c] border border-[#3a3530]
                                    hover:border-[#4a4540] transition-all duration-300
                                    flex flex-col overflow-hidden
                                "
                            >
                                {/* Imagen de la prenda */}
                                {/* Fotos de la prenda: carrusel + click para verlas en grande */}
                                <ImageGallery
                                    images={getClotheImages(clothe)}
                                    alt={clothe.name}
                                    className="aspect-square"
                                />

                                {/* Info y acciones */}
                                <div className="p-3 flex flex-col gap-2">
                                    <p className="text-[#e8d5b0] text-sm tracking-wide truncate">
                                        {clothe.name}
                                    </p>

                                    {/* Tags de categorías */}
                                    <div className="flex flex-wrap gap-1">
                                        {/* Primero, las etiquetas que son IDs únicos */}
                                        {[
                                            getLabelById(CLOTHING_TYPES, clothe.typeId),
                                            getLabelById(SIZES, clothe.sizeId),
                                            getLabelById(MATERIALS, clothe.materialId),
                                            getLabelById(FITS, clothe.fitId)
                                        ].filter(label => label).map((label, i) => (
                                            <span key={`attr-${i}`} className="text-[9px] tracking-[0.1em] uppercase text-[#6b6258] border border-[#3a3530] px-2 py-0.5">{label}</span>
                                        ))}

                                        {/* Ahora, mapeamos la lista de colores (ManyToMany) */}
                                        {clothe.colorIds && clothe.colorIds.map(colorIds => (
                                            <span
                                                key={`color-${colorIds.id}`}
                                                className="text-[9px] tracking-[0.1em] uppercase text-[#6b6258] border border-[#3a3530] px-2 py-0.5"
                                            >
                                            {colorIds.name} {/* Aquí accedes directamente al nombre del color */}
                                            </span>
                                        ))}
                                    </div>

                                    {/* Botones editar / eliminar */}
                                    <div className="flex gap-2 mt-1">
                                        <button
                                            onClick={() => openEditState(clothe)}
                                            className="
                                                flex-1 py-1.5 text-[9px] tracking-[0.15em] uppercase
                                                border border-[#4a4540] text-[#6b6258]
                                                hover:border-[#c49a6c] hover:text-[#c49a6c]
                                                transition-all duration-300
                                            "
                                        >
                                            Editar
                                        </button>
                                        <button
                                            onClick={() => deleteClothe(clothe.id)}
                                            disabled={!!deletingIds[clothe.id]}
                                            className="
                                                flex-1 py-1.5 text-[9px] tracking-[0.15em] uppercase
                                                border border-[#4a4540] text-[#4a4540]
                                                hover:border-red-900 hover:text-red-700
                                                transition-all duration-300
                                                flex items-center justify-center
                                                disabled:cursor-wait
                                            "
                                        >
                                            {deletingIds[clothe.id] ? <Spinner size={3} color="#c49a6c" /> : "Eliminar"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>


            {/* Crear prenda */}
            {showCreateState && (
                <div
                    className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6"
                    onClick={() => setShowCreateState(false)} // --> cierra al hacer clic en el fondo
                >
                    {/* stopPropagation evita que el clic dentro cierre el modal */}
                    <div
                        className="bg-[#221f1c] border border-[#3a3530] w-full max-w-md p-8 max-h-[90vh] overflow-y-auto"
                        onClick={e => e.stopPropagation()}
                    >
                        <h3 className="text-[#e8d5b0] text-lg font-light tracking-widest mb-1">Nueva prenda</h3>
                        <div className="w-6 h-px bg-[#c49a6c] mb-8"></div>

                        <form onSubmit={createClothe} className="flex flex-col gap-6">

                            {/* Foto de la prenda */}
                            {renderPhotosField()}

                            {/* Nombre de la prenda */}
                            <div>
                                <label className={labelClass}>Nombre</label>
                                <input
                                    name="name"
                                    value={form.name}
                                    onChange={handleFormChange}
                                    placeholder="Ej: Remera blanca de algodón"
                                    className={inputClass}
                                />
                            </div>

                            {/* Tipo de prenda */}
                            <div>
                                <label className={labelClass}>Tipo de prenda</label>
                                <select name="typeId" value={form.typeId} onChange={handleFormChange}  className={selectClass}>
                                    <option value={""} disabled>Seleccioná un tipo</option>
                                    {CLOTHING_TYPES.map(t => (
                                        <option key={t.id} value={t.id}>{t.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Talle */}
                            <div>
                                <label className={labelClass}>Talle</label>
                                <select name="sizeId" value={form.sizeId} onChange={handleFormChange}  className={selectClass}>
                                    <option value={""} disabled>Seleccioná un talle</option>
                                    {SIZES.map(t => (
                                        <option key={t.id} value={t.id}>{t.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Material */}
                            <div>
                                <label className={labelClass}>Material</label>
                                <select name="materialId" value={form.materialId} onChange={handleFormChange}  className={selectClass}>
                                    <option value={""} disabled>Seleccioná un material</option>
                                    {MATERIALS.map(m => (
                                        <option key={m.id} value={m.id}>{m.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Fit */}
                            <div>
                                <label className={labelClass}>Corte (Fit)</label>
                                <select name="fitId" value={form.fitId} onChange={handleFormChange}  className={selectClass}>
                                    <option value={""} disabled>Seleccioná un corte</option>
                                    {FITS.map(f => (
                                        <option key={f.id} value={f.id}>{f.label}</option>
                                    ))}
                                </select>
                            </div>

                            {/*Cambio el coso de colores para que ahora sea con tags y no con select*/}
                            <div>
                            <label className={labelClass}>Colores</label>
                            <div className="flex flex-wrap gap-2">
                                {COLORS.map(c => {
                                    const isSelected = form.colorIds?.includes(c.id);
                                    return (
                                        <button
                                            type="button"
                                            key={c.id}
                                            onClick={() => toggleColor(c.id)}
                                            className={`px-3 py-1 text-[10px] uppercase tracking-widest border transition-colors duration-200 ${
                                                isSelected
                                                    ? "bg-[#c49a6c] border-[#c49a6c] text-[#221f1c]"
                                                    : "border-[#4a4540] text-[#a39a8e] hover:border-[#c49a6c] hover:text-[#c49a6c]"
                                            }`}
                                        >
                                            {c.label}
                                        </button>
                                    );
                                })}
                            </div>
                            </div>

                            <div>
                                <label className={labelClass}>
                                    Nivel de preferencia
                                </label>

                                {/* slider */}
                                <input
                                    type="range"
                                    name="preferenceLevel"
                                    min={1}
                                    max={100}
                                    value={form.preferenceLevel}
                                    onChange={handleFormChange}
                                    className="w-full accent-[#c49a6c] mt-2"
                                />

                                {/* muestra el valor actual mientras vas moviendo el slider */}
                                <div className="flex justify-between mt-1">
                                    <span className="text-[#4a4540] text-[10px] tracking-[0.15em] uppercase">No me gusta</span>
                                    <span className="text-[#c49a6c] text-sm font-light">{form.preferenceLevel}</span>
                                    <span className="text-[#4a4540] text-[10px] tracking-[0.15em] uppercase">Favorita</span>
                                </div>
                            </div>

                            {/* Botones */}
                            <div className="flex gap-4 mt-2">
                                <button
                                    type="submit"
                                    disabled={uploading || isCreating}
                                    className="flex-1 py-3 bg-[#c49a6c] hover:bg-[#e8d5b0] text-[#221f1c] text-xs font-semibold tracking-[0.2em] uppercase transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                >
                                    {isCreating ? <Spinner /> : "Guardar prenda"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { setShowCreateState(false); setForm(EmptyForm); }}
                                    disabled={isCreating}
                                    className="flex-1 py-3 border border-[#4a4540] hover:border-[#6b6258] text-[#6b6258] text-xs tracking-[0.2em] uppercase transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}


            {/* Editar prenda */}
            {editingClothe && (
                <div
                    className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6"
                    onClick={() => { setEditingClothe(null); setForm(EmptyForm); }}
                >
                    <div
                        className="bg-[#221f1c] border border-[#3a3530] w-full max-w-md p-8 max-h-[90vh] overflow-y-auto"
                        onClick={e => e.stopPropagation()}
                    >
                        <h3 className="text-[#e8d5b0] text-lg font-light tracking-widest mb-1">Editar prenda</h3>
                        <div className="w-6 h-px bg-[#c49a6c] mb-8"></div>

                        <form onSubmit={updateClothe} className="flex flex-col gap-6">

                            {/* Foto --> si ya tiene imagen la mostramos como preview */}
                            {renderPhotosField()}

                            <div>
                                <label className={labelClass}>Nombre</label>
                                <input name="name" value={form.name} onChange={handleFormChange}
                                       required className={inputClass}/>
                            </div>

                            <div>
                                <label className={labelClass}>Tipo de prenda</label>
                                <select name="typeId" value={form.typeId} onChange={handleFormChange} required
                                        className={selectClass}>
                                    <option value={""} disabled>Seleccioná un tipo</option>
                                    {CLOTHING_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>Talle</label>
                                <select name="sizeId" value={form.sizeId} onChange={handleFormChange} required
                                        className={selectClass}>
                                    <option value={""} disabled>Seleccioná un talle</option>
                                    {SIZES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>Material</label>
                                <select name="materialId" value={form.materialId} onChange={handleFormChange} required
                                        className={selectClass}>
                                    <option value={""} disabled>Seleccioná un material</option>
                                    {MATERIALS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                                </select>
                            </div>

                            <div>
                            <label className={labelClass}>Colores</label>
                            <div className="flex flex-wrap gap-2">
                                {COLORS.map(c => {
                                    const isSelected = form.colorIds?.includes(c.id);
                                    return (
                                        <button
                                            type="button"
                                            key={c.id}
                                            onClick={() => toggleColor(c.id)}
                                            className={`px-3 py-1 text-[10px] uppercase tracking-widest border transition-colors duration-200 ${
                                                isSelected
                                                    ? "bg-[#c49a6c] border-[#c49a6c] text-[#221f1c]"
                                                    : "border-[#4a4540] text-[#a39a8e] hover:border-[#c49a6c] hover:text-[#c49a6c]"
                                            }`}
                                        >
                                            {c.label}
                                        </button>
                                    );
                                })}
                            </div>
                            </div>

                            <div>
                                <label className={labelClass}>Corte (Fit)</label>
                                <select name="fitId" value={form.fitId} onChange={handleFormChange} required
                                        className={selectClass}>
                                    <option value={""} disabled>Seleccioná un corte</option>
                                    {FITS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className={labelClass}>
                                    Nivel de preferencia
                                </label>

                                <input
                                    type="range"
                                    name="preferenceLevel"
                                    min={1}
                                    max={100}
                                    value={form.preferenceLevel}
                                    onChange={handleFormChange}
                                    className="w-full accent-[#c49a6c] mt-2"
                                />

                                <div className="flex justify-between mt-1">
                                    <span
                                        className="text-[#4a4540] text-[10px] tracking-[0.15em] uppercase">No me gusta</span>
                                    <span className="text-[#c49a6c] text-sm font-light">{form.preferenceLevel}</span>
                                    <span
                                        className="text-[#4a4540] text-[10px] tracking-[0.15em] uppercase">Favorita</span>
                                </div>
                            </div>

                            <div className="flex gap-4 mt-2">
                                <button
                                    type="submit"
                                    disabled={uploading || isUpdating}
                                    className="
                                        flex-1 py-3 bg-[#c49a6c] hover:bg-[#e8d5b0]
                                        text-[#221f1c] text-xs font-semibold
                                        tracking-[0.2em] uppercase transition-all duration-300
                                        disabled:opacity-40 disabled:cursor-not-allowed
                                        flex items-center justify-center
                                    "
                                >
                                    {isUpdating ? <Spinner /> : "Guardar cambios"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingClothe(null);
                                        setForm(EmptyForm);
                                    }}
                                    className="
                                        flex-1 py-3 border border-[#4a4540]
                                        hover:border-[#6b6258] text-[#6b6258]
                                        text-xs tracking-[0.2em] uppercase transition-all duration-300
                                    "
                                >
                                    Cancelar
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
            {/* Botón flotante para abrir el chat */}
            <button
                onClick={() => setShowChat(true)}
                className="
        fixed bottom-20 right-6 z-40
        w-14 h-14 rounded-full
        bg-[#c49a6c] hover:bg-[#e8d5b0]
        text-[#221f1c] text-xl
        shadow-lg transition-all duration-300
        flex items-center justify-center
    "
            >
                ✦
            </button>

            {/* Panel del chat */}
            {showChat && (
                <div className="fixed bottom-36 right-6 z-50 w-80 bg-[#221f1c] border border-[#3a3530] flex flex-col shadow-2xl"
                     style={{ height: "420px" }}>

                    {/* Header con pestañas */}
                    <div className="border-b border-[#3a3530]">
                        <div className="flex items-center justify-between px-4 py-3">
                            <div>
                                <p className="text-[#e8d5b0] text-xs tracking-widest uppercase">GROQ</p>
                                <p className="text-[#6b6258] text-[10px] tracking-wide">Preguntale a Groq una recomendación</p>
                            </div>
                            <button
                                onClick={() => setShowChat(false)}
                                className="text-[#4a4540] hover:text-[#e8d5b0] transition-colors text-lg"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Pestañas de chats */}
                        <div className="flex gap-1 px-2 pb-2 overflow-x-auto">
                            {chatHistory.map(chat => (
                                <div
                                    key={chat.id}
                                    className="flex items-center gap-1 bg-[#2a2622] rounded px-2 py-1 text-[10px] flex-shrink-0"
                                >
                                    <button
                                        onClick={() => setCurrentChatId(chat.id)}
                                        className={`tracking-wide transition-colors ${
                                            currentChatId === chat.id
                                                ? "text-[#c49a6c]"
                                                : "text-[#6b6258] hover:text-[#8a7d6e]"
                                        }`}
                                    >
                                        {chat.title}
                                    </button>
                                    <button
                                        onClick={() => deleteChat(chat.id)}
                                        className="text-[#4a4540] hover:text-red-600 transition-colors"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                            <button
                                onClick={createNewChat}
                                className="text-[#4a4540] hover:text-[#c49a6c] text-xs tracking-widest px-2 py-1 flex-shrink-0 transition-colors"
                            >
                                + Nuevo
                            </button>
                        </div>
                    </div>

                    {/* Preguntas frecuentes */}
                    {getCurrentChat().messages.length === 0 && (
                        <div className="px-4 py-2 border-b border-[#3a3530] bg-[#2a2622]">
                            <p className="text-[#6b6258] text-[9px] tracking-widest uppercase mb-2">Preguntas frecuentes</p>
                            <div className="flex flex-col gap-1">
                                {FAQ_QUESTIONS.map(faq => (
                                    <button
                                        key={faq.id}
                                        onClick={() => {
                                            sendChatMessageWithText(faq.question);
                                        }}
                                        className="text-left text-[9px] tracking-wide text-[#8a7d6e] hover:text-[#c49a6c] border border-[#3a3530] hover:border-[#4a4540] px-2 py-1.5 rounded transition-all"
                                    >
                                        {faq.question}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Mensajes */}
                    <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                        {getCurrentChat().messages.length === 0 && (
                            <p className="text-[#4a4540] text-xs tracking-wide text-center mt-8">
                                Preguntame qué ponerte hoy, cómo combinar una prenda, o pedime un outfit para una ocasión especial.
                            </p>
                        )}
                        {getCurrentChat().messages.map((msg, i) => (
                            <div
                                key={i}
                                className={`text-xs leading-relaxed px-3 py-2 max-w-[85%] ${
                                    msg.role === "user"
                                        ? "bg-[#2a2622] text-[#e8d5b0] self-end border border-[#4a4540]"
                                        : "bg-[#c49a6c]/10 text-[#c49a6c] self-start border border-[#c49a6c]/20"
                                }`}
                            >
                                {msg.clothes ?
                                    renderClotheLinks(msg.text, msg.clothes, handleClotheClick)
                                    : msg.text
                                }
                            </div>
                        ))}
                        {chatLoading && (
                            <p className="text-[#6b6258] text-[10px] tracking-[0.2em] uppercase animate-pulse self-start">
                                Pensando...
                            </p>
                        )}
                    </div>

                    {/* Input */}
                    <div className="flex border-t border-[#3a3530]">
                        <input
                            value={chatInput}
                            onChange={e => setChatInput(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && !chatLoading && sendChatMessage()}
                            placeholder="¿Qué me pongo hoy?"
                            disabled={chatLoading}
                            className="
                    flex-1 bg-transparent px-4 py-3
                    text-[#e8d5b0] text-xs placeholder-[#4a4540]
                    outline-none
                "
                        />
                        <button
                            onClick={sendChatMessage}
                            disabled={chatLoading || !chatInput.trim()}
                            className="
                    px-4 text-[#c49a6c] hover:text-[#e8d5b0]
                    disabled:text-[#4a4540] transition-colors text-sm
                    flex items-center justify-center
                "
                        >
                            {chatLoading ? <Spinner size={3} color="#c49a6c" /> : "→"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}


export default Wardrobe;