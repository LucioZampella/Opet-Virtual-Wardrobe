package com.virtualwardrobe.backend.models.searchFeed;

import com.virtualwardrobe.backend.models.friends.CRUD.Follower;
import com.virtualwardrobe.backend.models.friends.CRUD.FriendsService;
import com.virtualwardrobe.backend.models.post.PostCrud.Post;
import com.virtualwardrobe.backend.models.post.PostCrud.PostRepositorie;
import com.virtualwardrobe.backend.models.post.PostDTO.PostResponseDTO;
import com.virtualwardrobe.backend.models.preferences.PreferencesService;
import com.virtualwardrobe.backend.models.preferences.UserPreferences;
import com.virtualwardrobe.backend.models.clothe.Clothe;
import com.virtualwardrobe.backend.models.user.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
public class SearchFeedService {

    @Autowired
    private PostRepositorie postRepo;

    @Autowired
    private PreferencesService preferencesService;

    @Autowired
    private FriendsService friendsService;

    public Page<PostResponseDTO> generarFeed(Integer userId, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by("fechaCreacion").descending());
        Page<Post> postPage = postRepo.findAll(pageable); // --> Dado un size, cargamos simplente
        // los n post que van a estar antes de que se tenga que recargar otra vez scrolleando

        return getPostResponseDTOS(userId, pageable, postPage);
    }

    public Page<PostResponseDTO> generarConFiltros(String name, Integer typeId, Integer sizeId,
                                                   Integer materialId, Integer fitId,
                                                   List<Long> colorIds, int userId, int page, int size) {

        Pageable pageable = PageRequest.of(page, size, Sort.by("fechaCreacion").descending());
        Page<Post> postPage = postRepo.findFilteredClothes(name, typeId, sizeId, materialId, fitId, colorIds, pageable);

        return getPostResponseDTOS(userId, pageable, postPage);

    }

    public Page<PostResponseDTO> generarFeedAmigos(Integer userId, int page, int size) {
        Pageable pageable = PageRequest.of(page, size, Sort.by("fechaCreacion").descending());

        // 1. Ahora obtenemos directamente la lista de entidades de Usuarios que son amigos
        List<User> friends = friendsService.findAllFriendsOfUser(userId);

        // 2. Extraemos los IDs de forma directa y mucho más limpia
        List<Integer> friendsIds = friends.stream()
                .map(User::getId) // O el método getter que use tu entidad (ej: getUserId())
                .toList();

        // 3. Si no tiene amigos, devolvemos una página vacía de inmediato
        if (friendsIds.isEmpty()) {
            return new PageImpl<>(new ArrayList<>(), pageable, 0);
        }

        // 4. Buscamos los posts de esos IDs
        Page<Post> postPage = postRepo.findByUserIdIn(friendsIds, pageable);

        return getPostResponseDTOS(userId, pageable, postPage);
    }

    private Page<PostResponseDTO> getPostResponseDTOS(int userId, Pageable pageable, Page<Post> postPage) {
        List<UserPreferences> userPreferences = preferencesService.obtenerTodas(userId);
        List<PostResponseDTO> dtos = postPage.getContent().stream()
                // --> No se muestran publicaciones de cuentas privadas que el usuario no sigue
                .filter(post -> friendsService.puedeVerContenido(userId, post.getUser()))
                .map(post -> {
                    double score = calcularScore(post, userPreferences);
                    return convertToDto(post, score);
                })
                .sorted(Comparator.comparingDouble(PostResponseDTO::getScore).reversed())
                .toList();

        return new PageImpl<>(dtos, pageable, postPage.getTotalElements());
    }


    private double calcularScore(Post post, List<UserPreferences> prefs) {
        double totalScore = 0.0;

        if (post.getOutfit() != null) { //--> Si es un outfit
            for (Clothe prenda : post.getOutfit().getClothes()) {
                totalScore += evaluarPrenda(prenda, prefs);
            }
        } else if (post.getClothe() != null) { //--> Si es una clothe
            totalScore += evaluarPrenda(post.getClothe(), prefs);
        }

        return totalScore;
    }

    private double evaluarPrenda(Clothe prenda, List<UserPreferences> prefs) {
        double points = 0;

        for (UserPreferences pref : prefs) {
            boolean coincidence = false;
            double weight = 0.0;

            switch (pref.getAttributeType()) {
                case TYPES -> {
                    coincidence = prenda.getTypeId() == (pref.getAttributeId());
                    weight = 5.0;
                }

                case FITS -> {
                    coincidence = prenda.getFitId() == pref.getAttributeId();
                    weight = 2.0;
                }

                case COLORS -> {
                    coincidence = prenda.getColorIds().stream().anyMatch(c -> c.getId() == pref.getAttributeId());
                    weight = 1.5;
                }

                case SIZES -> {
                    coincidence = prenda.getSizeId() == pref.getAttributeId();
                    weight = 1.0;
                }

                case MATERIALS -> {
                    coincidence = prenda.getMaterialId() == pref.getAttributeId();
                    weight = 0.5;
                }

            }

            if (coincidence) {
                points += (pref.getScore() * weight);
            }
        }
        return points;
    }

    private PostResponseDTO convertToDto(Post post, double score) {
        PostResponseDTO dto = new PostResponseDTO();
        dto.setId(post.getId());
        dto.setUserId(post.getUser().getId());
        dto.setScore(score);
        dto.setUsername(post.getUser().getUsername());
        dto.setCaption(post.getDescripcion());
        dto.setAvatarUrl(post.getUser().getAvatar_url());

        if (post.getOutfit() != null) {
            dto.setType("OUTFIT");
            dto.setTitle(post.getOutfit().getName());
            List<String> images = post.getOutfit().getClothes().stream()
                    .map(Clothe::getImage_url)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toList());
            dto.setClothesImages(images);
        } else if (post.getClothe() != null) {
            dto.setType("CLOTHES");
            dto.setTitle(post.getClothe().getName());
            dto.setImage_url(post.getClothe().getImage_url());
        }

        return dto;
    }
    public Page<PostResponseDTO> filtrar(String name, Integer typeId, Integer sizeId,
                                                   Integer materialId, Integer fitId,
                                                   List<Long> colorIds, int userId, int page, int size) {

        Pageable pageable = PageRequest.of(page, size);
        List<Long> colorIdsParam = (colorIds == null || colorIds.isEmpty()) ? List.of(-1L) : colorIds;
        Page<Post> postPage = postRepo.findFiltered(name, typeId, sizeId, materialId, fitId, colorIdsParam, pageable);

        return getPostResponseDTOS(userId, pageable, postPage);
    }}