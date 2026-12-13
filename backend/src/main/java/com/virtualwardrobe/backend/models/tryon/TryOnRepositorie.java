package com.virtualwardrobe.backend.models.tryon;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TryOnRepositorie extends JpaRepository<TryOn, Integer> {

    List<TryOn> findByUserIdOrderByCreatedAtDesc(int userId);

    List<TryOn> findByUserIdAndStatus(int userId, TryOnStatus status);
}
