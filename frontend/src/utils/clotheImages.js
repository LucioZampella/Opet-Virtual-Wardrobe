// Devuelve todas las fotos de una prenda. Las prendas viejas solo tienen image_url.
export const getClotheImages = (clothe) => {
    if (!clothe) return [];
    if (Array.isArray(clothe.images) && clothe.images.length > 0) return clothe.images;
    return clothe.image_url ? [clothe.image_url] : [];
};
