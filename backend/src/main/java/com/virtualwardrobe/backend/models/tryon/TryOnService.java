package com.virtualwardrobe.backend.models.tryon;

import com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException;
import com.virtualwardrobe.backend.exceptions.TryOnException.InvalidTryOnException;
import com.virtualwardrobe.backend.models.clothe.Clothe;
import com.virtualwardrobe.backend.models.clothe.ClotheRepositorie;
import com.virtualwardrobe.backend.models.tryon.dto.TryOnRequestDTO;
import com.virtualwardrobe.backend.models.tryon.dto.TryOnResponseDTO;
import com.virtualwardrobe.backend.models.user.User;
import com.virtualwardrobe.backend.models.user.UserRepositorie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

@Service
public class TryOnService {

    // Si una prueba quedó "procesando" más que esto (por ejemplo, se reinició el servidor), se da por fallida.
    private static final int STALE_MINUTES = 15;

    @Autowired
    private TryOnRepositorie repo;
    @Autowired
    private ClotheRepositorie clotheRepo;
    @Autowired
    private UserRepositorie userRepo;
    @Autowired
    private TryOnProcessor processor;

    public TryOnResponseDTO crear(TryOnRequestDTO dto, int userId) {
        if (!dto.getPersonImageUrl().startsWith("https://")) {
            throw new InvalidTryOnException("La foto tiene que ser una URL https válida");
        }

        // Una sola prueba a la vez por usuario: cuidamos la cuota gratuita de GPU.
        boolean enCurso = repo.findByUserIdAndStatus(userId, TryOnStatus.PROCESSING).stream()
                .anyMatch(t -> !marcarSiQuedoColgada(t));
        if (enCurso) {
            throw new InvalidTryOnException("Ya tenés una prueba en proceso. Esperá a que termine.");
        }

        List<TryOnGarment> garments = validarPrendas(dto.getClotheIds(), userId);

        User user = userRepo.findById(userId)
                .orElseThrow(() -> new InvalidTryOnException("Usuario no encontrado"));

        TryOn tryOn = new TryOn();
        tryOn.setUser(user);
        tryOn.setPersonImageUrl(dto.getPersonImageUrl());
        tryOn.setStatus(TryOnStatus.PROCESSING);
        tryOn.setCompletedSteps(0);
        tryOn.setCreatedAt(LocalDateTime.now());
        tryOn.setGarments(garments);
        tryOn = repo.save(tryOn); // se guarda (commit) antes de lanzar el proceso en segundo plano

        processor.process(tryOn.getId());
        return TryOnResponseDTO.from(tryOn);
    }

    public TryOnResponseDTO buscar(int id, int userId) {
        TryOn tryOn = obtenerPropia(id, userId);
        marcarSiQuedoColgada(tryOn);
        return TryOnResponseDTO.from(tryOn);
    }

    public List<TryOnResponseDTO> listar(int userId) {
        return repo.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .peek(this::marcarSiQuedoColgada)
                .map(TryOnResponseDTO::from)
                .toList();
    }

    public void eliminar(int id, int userId) {
        TryOn tryOn = obtenerPropia(id, userId);
        if (tryOn.getStatus() == TryOnStatus.PROCESSING && !marcarSiQuedoColgada(tryOn)) {
            throw new InvalidTryOnException("No podés eliminar una prueba mientras se está generando");
        }
        repo.delete(tryOn);
    }

    // Reglas del modelo: como máximo una prenda de arriba y una de abajo, o un vestido/enterizo solo.
    private List<TryOnGarment> validarPrendas(List<Integer> clotheIds, int userId) {
        List<Integer> ids = new ArrayList<>(new LinkedHashSet<>(clotheIds));
        List<Clothe> clothes = clotheRepo.findByIdIn(ids);
        if (clothes.size() != ids.size()) {
            throw new InvalidTryOnException("Alguna de las prendas no existe");
        }

        Map<GarmentCategory, Clothe> porCategoria = new EnumMap<>(GarmentCategory.class);
        for (Clothe c : clothes) {
            if (c.getUser() == null || c.getUser().getId() != userId) {
                throw new UnauthorizedActionException("Solo podés probarte prendas de tu ropero");
            }
            GarmentCategory category = GarmentCategory.fromTypeId(c.getTypeId());
            if (category == null) {
                throw new InvalidTryOnException("\"" + c.getName() + "\" no se puede probar: "
                        + "solo se admiten prendas de arriba, de abajo y vestidos/enterizos");
            }
            if (porCategoria.containsKey(category)) {
                throw new InvalidTryOnException("Elegí una sola prenda de cada tipo (arriba, abajo o vestido)");
            }
            if (imagenDe(c) == null) {
                throw new InvalidTryOnException("\"" + c.getName() + "\" no tiene foto");
            }
            porCategoria.put(category, c);
        }

        if (porCategoria.containsKey(GarmentCategory.DRESS) && porCategoria.size() > 1) {
            throw new InvalidTryOnException("Un vestido o enterizo se prueba solo, sin otras prendas");
        }

        // EnumMap recorre en orden UPPER, LOWER, DRESS: primero arriba y después abajo.
        List<TryOnGarment> garments = new ArrayList<>();
        porCategoria.forEach((category, c) ->
                garments.add(new TryOnGarment(c.getId(), c.getName(), imagenDe(c), category)));
        return garments;
    }

    private String imagenDe(Clothe c) {
        if (c.getImage_url() != null && !c.getImage_url().isBlank()) return c.getImage_url();
        if (c.getImages() != null && !c.getImages().isEmpty()) return c.getImages().get(0);
        return null;
    }

    private TryOn obtenerPropia(int id, int userId) {
        TryOn tryOn = repo.findById(id)
                .orElseThrow(() -> new RuntimeException("Error 404: Prueba virtual no encontrada"));
        if (tryOn.getUser().getId() != userId) {
            throw new UnauthorizedActionException("No tenés permiso para ver esta prueba");
        }
        return tryOn;
    }

    // Devuelve true si la prueba estaba colgada y se marcó como fallida.
    private boolean marcarSiQuedoColgada(TryOn tryOn) {
        if (tryOn.getStatus() == TryOnStatus.PROCESSING
                && tryOn.getCreatedAt() != null
                && tryOn.getCreatedAt().isBefore(LocalDateTime.now().minusMinutes(STALE_MINUTES))) {
            tryOn.setStatus(TryOnStatus.FAILED);
            tryOn.setErrorMessage("La prueba no terminó a tiempo. Probá de nuevo.");
            repo.save(tryOn);
            return true;
        }
        return false;
    }
}
