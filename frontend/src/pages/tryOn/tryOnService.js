// Llamadas al backend para la prueba virtual (probador)
import { API_URL as BASE_API_URL } from "../../modules/config.js";

const API_URL = `${BASE_API_URL}/try-on`;

const CLOUDINARY_CLOUD_NAME = "ducp0gbgq";
const CLOUDINARY_UPLOAD_PRESET = "opet_clothes";

// Tipos de prenda que el modelo puede probar (mismos ids que en el backend, GarmentCategory)
export const TRYON_CATEGORIES = [
    { key: "UPPER", label: "Arriba", typeIds: [1, 5, 9, 10, 11, 12, 13, 14] },
    { key: "LOWER", label: "Abajo", typeIds: [6, 7, 19] },
    { key: "DRESS", label: "Vestido / Enterizo", typeIds: [2, 20, 28] },
];

export const getTryOnCategory = (typeId) =>
    TRYON_CATEGORIES.find(c => c.typeIds.includes(Number(typeId)))?.key ?? null;

const readError = async (response, fallback) => {
    const text = await response.text();
    return text || fallback;
};

export const tryOnService = {
    uploadPhoto: async (file) => {
        const data = new FormData();
        data.append("file", file);
        data.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
        const response = await fetch(
            `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
            { method: "POST", body: data }
        );
        const result = await response.json();
        if (!response.ok || !result.secure_url) throw new Error("No se pudo subir la foto");
        return result.secure_url;
    },

    create: async (personImageUrl, clotheIds, token) => {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ personImageUrl, clotheIds }),
        });
        if (!response.ok) throw new Error(await readError(response, "No se pudo iniciar la prueba"));
        return response.json();
    },

    get: async (id, token) => {
        const response = await fetch(`${API_URL}/${id}`, {
            headers: { "Authorization": `Bearer ${token}` },
        });
        if (!response.ok) throw new Error(await readError(response, "No se pudo consultar la prueba"));
        return response.json();
    },

    getMine: async (token) => {
        const response = await fetch(`${API_URL}/my`, {
            headers: { "Authorization": `Bearer ${token}` },
        });
        if (!response.ok) throw new Error(await readError(response, "No se pudo cargar el historial"));
        return response.json();
    },

    delete: async (id, token) => {
        const response = await fetch(`${API_URL}/${id}`, {
            method: "DELETE",
            headers: { "Authorization": `Bearer ${token}` },
        });
        if (!response.ok) throw new Error(await readError(response, "No se pudo eliminar la prueba"));
    },
};
