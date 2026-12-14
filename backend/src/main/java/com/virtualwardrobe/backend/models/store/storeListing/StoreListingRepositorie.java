package com.virtualwardrobe.backend.models.store.storeListing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface StoreListingRepositorie extends JpaRepository<StoreListing, Integer> {

    Optional<StoreListing> findByListingId(int listingId);

    List<StoreListing> findBySellerId(int sellerId);

    @Query("SELECT DISTINCT p FROM StoreListing p " +
                  "LEFT JOIN p.clothe.colorIds c " + // Hacemos join para acceder a los colores
                  "WHERE (:min IS NULL OR p.price >= :min) AND " +
                  "(:max IS NULL OR p.price <= :max) AND " +
                  "(:typeId IS NULL OR p.clothe.typeId = :typeId) AND " +
                  "(:sizeId IS NULL OR p.clothe.sizeId = :sizeId) AND " +
                  "(:materialId IS NULL OR p.clothe.materialId = :materialId) AND " +
                  "(:fitId IS NULL OR p.clothe.fitId = :fitId) AND " +
            "(COALESCE(:colorIds, NULL) IS NULL OR c.id IN :colorIds) AND " + // Usamos el ID del color
                  "LOWER(p.clothe.name) LIKE :namePattern")
    List<StoreListing> filterByAll(Double min, Double max, Integer typeId, Integer sizeId, Integer materialId,
                                   Integer fitId, List<Long> colorIds, String namePattern);

    List<StoreListing> findAllByOrderByDateDesc();

    // Bloquea la fila de la publicación (SELECT ... FOR UPDATE) mientras se decide una compra,
    // para que dos pagos simultáneos no puedan vender la misma prenda. Requiere transacción activa.
    @Query(value = "SELECT listing_id FROM store_listing WHERE listing_id = :id FOR UPDATE", nativeQuery = true)
    Optional<Integer> lockById(@Param("id") int listingId);

    Optional<StoreListing> findByClotheId(int clothe_id);

    boolean existsByClotheId(int clotheId);

    @Query(value = "SELECT l.listing_id FROM store_listing l " +
            "WHERE l.location IS NOT NULL " +
            "AND ST_DWithin(" +
            "CAST(l.location AS geography), " +
            "CAST(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326) AS geography), " +
            ":radiusMeters" +
            ") " +
            "ORDER BY ST_Distance(" +
            "CAST(l.location AS geography), " +
            "CAST(ST_SetSRID(ST_MakePoint(:lng, :lat), 4326) AS geography)" +
            ") ASC", nativeQuery = true)
    List<Integer> findNearbyListingIds(
            @Param("lat") double lat,
            @Param("lng") double lng,
            @Param("radiusMeters") double radiusMeters);
}
