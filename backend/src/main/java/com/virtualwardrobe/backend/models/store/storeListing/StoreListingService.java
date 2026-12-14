package com.virtualwardrobe.backend.models.store.storeListing;


import com.virtualwardrobe.backend.exceptions.StoreException.InvalidStoreException;
import com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException;
import com.virtualwardrobe.backend.models.store.storeListing.storeListingDTO.ListingResponseDTO;
import com.virtualwardrobe.backend.models.store.storeListing.storeListingDTO.StoreListingDTO;
import com.virtualwardrobe.backend.models.store.storeListing.storeListingDTO.UpdateListingDTO;
import com.virtualwardrobe.backend.models.user.User;
import com.virtualwardrobe.backend.models.user.UserRepositorie;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class StoreListingService {

    private static final GeometryFactory GEOMETRY_FACTORY = new GeometryFactory(new PrecisionModel(), 4326);

    @Autowired
    private StoreListingRepositorie repo;

    @Autowired
    private UserRepositorie userRepo;
    @Autowired
    private com.virtualwardrobe.backend.models.clothe.ClotheRepositorie clotheRepo;

    private Point toPoint(Double latitude, Double longitude) {
        if (latitude == null || longitude == null) {
            return null;
        }
        if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
            throw new InvalidStoreException("Coordenadas geográficas inválidas");
        }
        Point point = GEOMETRY_FACTORY.createPoint(new Coordinate(longitude, latitude));
        point.setSRID(4326);
        return point;
    }

    public void crear(StoreListingDTO dto, int sellerId) {
        StoreListing ls = new StoreListing();
        // --> Solo se puede vender una prenda propia
        com.virtualwardrobe.backend.models.clothe.Clothe prenda = clotheRepo.findById(dto.getClothesId())
                .orElseThrow(() -> new InvalidStoreException("Prenda no encontrada"));
        if (prenda.getUser() == null || prenda.getUser().getId() != sellerId) {
            throw new UnauthorizedActionException("No podés vender una prenda que no es tuya");
        }
        Optional<StoreListing> lst = repo.findByClotheId(dto.getClothesId());
        if (lst.isPresent()) {
            throw new InvalidStoreException("La prenda ya esta en venta");
        }

        Double lat = dto.getLatitude();
        Double lng = dto.getLongitude();
        if (lat == null || lng == null) {
            Optional<User> seller = userRepo.findById(sellerId);
            if (seller.isPresent()) {
                lat = seller.get().getLatitude();
                lng = seller.get().getLongitude();
            }
        }

        ls.setSellerId(sellerId);
        ls.setClothesId(dto.getClothesId());
        ls.setPrice(dto.getPrice());
        ls.setDescription(dto.getDescription());
        ls.setStatus(StoreStatus.ACTIVE);
        ls.setDate(LocalDate.now());
        ls.setLocation(toPoint(lat, lng));
        repo.save(ls);
    }

    public void modificar(int listingId, UpdateListingDTO dto, int sellerId) {
        StoreListing ls = repo.findById(listingId)
                .orElseThrow(() -> new InvalidStoreException("Publicación no encontrada"));

        if (ls.getSellerId() != sellerId) {
            throw new UnauthorizedActionException(" No tenés permiso para editar esta publicación");
        }

        ls.setPrice(dto.getPrice());
        ls.setStatus(dto.getStatus());
        ls.setDescription(dto.getDescription());
        if (dto.getLatitude() != null && dto.getLongitude() != null) {
            ls.setLocation(toPoint(dto.getLatitude(), dto.getLongitude()));
        }
        repo.save(ls);
    }

    public void eliminar(int listingId, int sellerId) {
        StoreListing ls = repo.findByListingId(listingId)
                .orElseThrow(() -> new InvalidStoreException("Publicación no encontrada"));

        if (ls.getSellerId() != sellerId) {
            throw new UnauthorizedActionException("No tenés permiso para eliminar esta publicación");
        }
        repo.deleteById(listingId);
    }

    public ListingResponseDTO buscarPorId(int listingId) {
        StoreListing ls = repo.findByListingId(listingId)
                .orElseThrow(() -> new InvalidStoreException(" Publicación no encontrada"));

        ListingResponseDTO dto = new ListingResponseDTO();
        dto.setListingId(ls.getListingId());
        dto.setSellerId(ls.getSellerId());
        dto.setClothesId(ls.getClothesId());
        dto.setPrice(ls.getPrice());
        dto.setDescription(ls.getDescription());
        dto.setStatus(ls.getStatus());
        dto.setDate(ls.getDate());
        dto.setLatitude(ls.getLatitude());
        dto.setLongitude(ls.getLongitude());
        return dto;
    }

    public List<StoreListing> listarTodas() {
        return repo.findAllByOrderByDateDesc();
    }

    public List<StoreListing> listarPorUserId(int sellerId) {
        return repo.findBySellerId(sellerId);
    }

    public List<StoreListing> filtrar(Double min, Double max, Integer typeId, Integer sizeId, Integer materialId,
                                      Integer fitId, List<Long> colorIds, String name,
                                      Double lat, Double lng, Double radiusKm) {
        String namePattern = (name == null || name.isBlank())
                ? "%"
                : "%" + name.trim().toLowerCase() + "%";
        List<StoreListing> filtered = repo.filterByAll(min, max, typeId, sizeId, materialId, fitId, colorIds, namePattern);

        if (lat != null && lng != null && radiusKm != null) {
            if (lat < -90 || lat > 90 || lng < -180 || lng > 180 || radiusKm <= 0) {
                throw new InvalidStoreException("Parámetros de búsqueda geográfica inválidos");
            }
            List<Integer> nearbyIds = repo.findNearbyListingIds(lat, lng, radiusKm * 1000.0);
            Map<Integer, Integer> orderMap = new HashMap<>();
            for (int i = 0; i < nearbyIds.size(); i++) {
                orderMap.put(nearbyIds.get(i), i);
            }
            return filtered.stream()
                    .filter(l -> orderMap.containsKey(l.getListingId()))
                    .sorted((a, b) -> Integer.compare(orderMap.get(a.getListingId()), orderMap.get(b.getListingId())))
                    .collect(Collectors.toList());
        }

        return filtered;
    }
}
