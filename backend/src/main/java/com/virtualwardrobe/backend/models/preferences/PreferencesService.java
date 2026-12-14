package com.virtualwardrobe.backend.models.preferences;

import com.virtualwardrobe.backend.models.clothe.Clothe;
import com.virtualwardrobe.backend.models.clothe.ClotheRepositorie;
import com.virtualwardrobe.backend.models.preferences.auxiliar.AttributeType;
import com.virtualwardrobe.backend.models.user.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class PreferencesService {

    @Autowired
    private PreferencesRepositorie repo;

    @Autowired
    private ClotheRepositorie clotheRepo;

    public void recalcularPreferences(User user) {
        List<Clothe> wardrobe = clotheRepo.findByUserId(user.getId());

        if (wardrobe.isEmpty()) return;

        Map<String, UserPreferences> existingByKey = new HashMap<>();
        for (UserPreferences pref : repo.findByUserId(user.getId())) {
            existingByKey.put(prefKey(pref.getAttributeType(), pref.getAttributeId()), pref);
        }

        List<UserPreferences> toSave = new java.util.ArrayList<>();
        LocalDateTime now = LocalDateTime.now();

        for (AttributeType type : new AttributeType[]{
                AttributeType.TYPES,
                AttributeType.COLORS,
                AttributeType.FITS,
                AttributeType.SIZES,
                AttributeType.MATERIALS
        }) {
            acumularPorType(user, wardrobe, type, existingByKey, toSave, now);
        }

        if (!toSave.isEmpty()) {
            repo.saveAll(toSave);
        }
    }
    public List<UserPreferences> obtenerTodas(Integer userId) {
        return repo.findByUserId(userId);
    }

    public List<UserPreferences> obtenerPorType(Integer userId, AttributeType type) {
        return repo.findByUserIdAndAttributeType(userId, type);
    }


    public void eliminarTodas(Integer userId) {
        List<UserPreferences> preferences = repo.findByUserId(userId);
        repo.deleteAll(preferences);
    }


    private String prefKey(AttributeType type, Integer attributeId) {
        return type.name() + ":" + attributeId;
    }

    private void acumularPorType(User user,
                                 List<Clothe> wardrobe,
                                 AttributeType type,
                                 Map<String, UserPreferences> existingByKey,
                                 List<UserPreferences> toSave,
                                 LocalDateTime now) {
        Map<Integer, Integer> scoreMap = new HashMap<>();
        int totalScore = 0;

        for (Clothe clothe : wardrobe) {
            List<Integer> attributeIds = obtenerAttributeId(clothe, type);
            for (Integer attributeId : attributeIds) {
                int coincidence = clothe.getPreferenceLevel();
                scoreMap.merge(attributeId, coincidence, Integer::sum);
                totalScore += coincidence;
            }
        }

        if (totalScore == 0) return;

        int finalTotal = totalScore;
        scoreMap.forEach((attributeId, rawScore) -> {
            int normalizedScore = (rawScore * 100) / finalTotal;
            String key = prefKey(type, attributeId);
            UserPreferences preference = existingByKey.get(key);
            if (preference == null) {
                preference = new UserPreferences();
                preference.setUser(user);
                preference.setAttributeType(type);
                preference.setAttributeId(attributeId);
                existingByKey.put(key, preference);
            }
            preference.setScore(normalizedScore);
            preference.setUpdatedAt(now);
            toSave.add(preference);
        });
    }

    public List<Integer> obtenerAttributeId(Clothe clothe, AttributeType type) {
        return switch (type) {
            case TYPES -> List.of(clothe.getTypeId());
            case COLORS -> clothe.getColorIds().stream().map(color -> color.getId()).toList();
            case FITS -> List.of(clothe.getFitId());
            case SIZES -> List.of(clothe.getSizeId());
            case MATERIALS -> List.of(clothe.getMaterialId());
        };
    }
}
