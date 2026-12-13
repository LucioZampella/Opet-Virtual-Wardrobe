import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { getClotheImages } from '../utils/clotheImages.js';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const referenceIcon = new L.DivIcon({
    className: 'custom-ref-marker',
    html: `<div style="width:14px;height:14px;border-radius:9999px;background:#c49a6c;border:2px solid #221f1c;box-shadow:0 0 0 3px rgba(196,154,108,0.4);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
});

function RecenterMap({ center }) {
    const map = useMap();
    useEffect(() => {
        if (center) {
            map.setView(center, map.getZoom());
        }
    }, [center, map]);
    return null;
}

function MapClickHandler({ onSelectReference }) {
    useMapEvents({
        click(e) {
            if (onSelectReference) {
                onSelectReference(e.latlng.lat, e.latlng.lng);
            }
        },
    });
    return null;
}

export default function StoreMap({
    listings = [],
    referenceLocation,
    radiusKm = 10,
    onSelectReference,
    onSelectListing,
}) {
    const listingsWithCoords = listings.filter(
        l => l.latitude != null && l.longitude != null
    );

    const defaultCenter = referenceLocation
        ? [referenceLocation.lat, referenceLocation.lng]
        : listingsWithCoords.length > 0
            ? [listingsWithCoords[0].latitude, listingsWithCoords[0].longitude]
            : [-34.6037, -58.3816];

    return (
        <div className="relative isolate z-0 border border-[#3a3530] bg-[#221f1c]">
            <div className="h-[380px] w-full">
                <MapContainer
                    center={defaultCenter}
                    zoom={12}
                    style={{ height: '100%', width: '100%' }}
                >
                    <TileLayer
                        attribution='&copy; OpenStreetMap'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <RecenterMap center={referenceLocation ? [referenceLocation.lat, referenceLocation.lng] : null} />
                    <MapClickHandler onSelectReference={onSelectReference} />

                    {referenceLocation && (
                        <>
                            <Marker
                                position={[referenceLocation.lat, referenceLocation.lng]}
                                icon={referenceIcon}
                            >
                                <Popup>
                                    <span className="text-xs font-medium">Ubicación de referencia</span>
                                </Popup>
                            </Marker>
                            <Circle
                                center={[referenceLocation.lat, referenceLocation.lng]}
                                radius={Number(radiusKm) * 1000}
                                pathOptions={{
                                    color: '#c49a6c',
                                    fillColor: '#c49a6c',
                                    fillOpacity: 0.12,
                                    weight: 1.5,
                                }}
                            />
                        </>
                    )}

                    {listingsWithCoords.map(listing => {
                        const imgs = getClotheImages(listing.clothe);
                        return (
                            <Marker
                                key={listing.listingId}
                                position={[listing.latitude, listing.longitude]}
                            >
                                <Popup>
                                    <div className="min-w-[160px] max-w-[200px] space-y-2">
                                        {imgs[0] && (
                                            <img
                                                src={imgs[0]}
                                                alt={listing.clothe?.name || 'Prenda'}
                                                className="w-full h-24 object-cover"
                                            />
                                        )}
                                        <div>
                                            <p className="font-semibold text-xs text-[#221f1c] m-0">
                                                {listing.clothe?.name || 'Prenda'}
                                            </p>
                                            <p className="text-xs text-[#8a6a42] font-semibold m-0">
                                                ${listing.price}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => onSelectListing(listing)}
                                            className="w-full py-1.5 px-2 bg-[#221f1c] text-[#e8d5b0] text-[10px] tracking-[0.15em] uppercase cursor-pointer hover:bg-[#3a3530]"
                                        >
                                            Ver detalles
                                        </button>
                                    </div>
                                </Popup>
                            </Marker>
                        );
                    })}
                </MapContainer>
            </div>
            <div className="px-3 py-2 border-t border-[#3a3530] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#8a7d6e]">
                <span>
                    Hacé clic en el mapa para fijar el punto de búsqueda · {listingsWithCoords.length} publicación(es) con ubicación
                </span>
            </div>
        </div>
    );
}
