package com.virtualwardrobe.backend.models.clothe;

import com.virtualwardrobe.backend.exceptions.ClotheException.InvalidClotheException;
import com.virtualwardrobe.backend.exceptions.OutfitException.InvalidOutfitException;
import com.virtualwardrobe.backend.exceptions.StoreException.InvalidStoreException;
import com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException;
import com.virtualwardrobe.backend.models.clothe.clotheDTO.ClotheDTO;
import com.virtualwardrobe.backend.models.clothe.clotheDTO.ClotheResponseDTO;
import com.virtualwardrobe.backend.models.clothe.clotheDTO.clotheProperties.color.Color;
import com.virtualwardrobe.backend.models.clothe.clotheDTO.clotheProperties.color.ColorRepository;
import com.virtualwardrobe.backend.models.notification.facade.NotificationFacade;
import com.virtualwardrobe.backend.models.notification.facade.strategy.EmailNotificationStrategy;
import com.virtualwardrobe.backend.models.outfit.outfitCRUD.OutfitRepositorie;
import com.virtualwardrobe.backend.models.preferences.PreferencesService;
import com.virtualwardrobe.backend.models.store.storeListing.StoreListingRepositorie;
import com.virtualwardrobe.backend.models.user.User;
import com.virtualwardrobe.backend.models.user.UserRepositorie;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class ClotheService {

    @Autowired
    private ClotheRepositorie repo;

    @Autowired
    private PreferencesService preferencesService;

    @Autowired
    private OutfitRepositorie outfitRepo;
    @Autowired
    private ColorRepository colorRepository;
    @Autowired
    private StoreListingRepositorie storeRepo;
    @Autowired
    private com.virtualwardrobe.backend.models.post.PostCrud.PostRepositorie postRepo;
    @Autowired
    private UserRepositorie UserRepo;
    @Autowired
    private  NotificationFacade notificationFacade;

    public void crear(ClotheDTO dto, int userId) {
        Clothe c = new Clothe();
        User user= UserRepo.findById(userId).get();

        if (dto.getColorIds() != null && !dto.getColorIds().isEmpty()) {
            List<Color> colorIds = colorRepository.findAllById(dto.getColorIds());
            c.setColorIds(colorIds);
        }
        c.setUser(user);
        c.setName(dto.getName());
        c.setFitId(dto.getFitId());
        List<String> imagenes = dto.resolverImagenes();
        if (c.getImages() == null) c.setImages(new java.util.ArrayList<>());
        c.getImages().clear();
        c.getImages().addAll(imagenes);
        c.setImage_url(imagenes.get(0));
        c.setMaterialId(dto.getMaterialId());
        c.setSizeId(dto.getSizeId());
        c.setTypeId(dto.getTypeId());
        c.setPreferenceLevel(dto.getPreferenceLevel());
        repo.save(c);
        preferencesService.recalcularPreferences(user);
        notificationFacade.notificate(userId,userId,"CREATE","Tu prenda se a creado correctamente");
    }

    public void modificar(int id, ClotheDTO dto, int userId) {
        Clothe c = repo.findById(id)
                .orElseThrow(() -> new InvalidClotheException("Prenda no encontrada"));

        if (c.getUser().getId() != userId) {
            throw new UnauthorizedActionException("No tenés permiso para editar esta prenda");
        }

        if (dto.getColorIds() != null && !dto.getColorIds().isEmpty()) {
            List<Color> colorIds = colorRepository.findAllById(dto.getColorIds());
            c.setColorIds(colorIds);
        }

        c.setName(dto.getName());
        c.setFitId(dto.getFitId());
        List<String> imagenes = dto.resolverImagenes();
        if (c.getImages() == null) c.setImages(new java.util.ArrayList<>());
        c.getImages().clear();
        c.getImages().addAll(imagenes);
        c.setImage_url(imagenes.get(0));
        c.setMaterialId(dto.getMaterialId());
        c.setSizeId(dto.getSizeId());
        c.setTypeId(dto.getTypeId());
        c.setPreferenceLevel(dto.getPreferenceLevel());
        repo.save(c);
        preferencesService.recalcularPreferences(c.getUser());
    }

    public void eliminar(int id, int userId) {
        Clothe c = repo.findById(id)
                .orElseThrow(() -> new InvalidClotheException("Prenda no encontrada"));

        if (c.getUser().getId() != userId) {
            throw new UnauthorizedActionException("No tenés permiso para eliminar esta prenda");
        }

        // Verificar si está en algún outfit
        boolean enOutfit = outfitRepo.findAll().stream()
                .anyMatch(o -> o.getClothes().stream().anyMatch(cl -> cl.getId() == id));
        if (enOutfit) {
            throw new InvalidOutfitException("No podés eliminar esta prenda porque está siendo usada en un outfit. Eliminá el outfit primero.");
        }

        // Verificar si tiene una publicación activa en la tienda
        boolean enTienda = storeRepo.findAll().stream()
                .anyMatch(s -> s.getClothesId() == id);
        if (enTienda) {
            throw new InvalidStoreException("No podés eliminar esta prenda porque tiene una publicación activa en la tienda. Eliminála primero.");
        }

        // Verificar si tiene una publicación en el perfil (si no, la FK de posts tira error 500)
        boolean enPost = postRepo.findAll().stream()
                .anyMatch(p -> p.getClothe() != null && p.getClothe().getId() == id);
        if (enPost) {
            throw new InvalidClotheException("No podés eliminar esta prenda porque tiene una publicación en tu perfil. Eliminála primero.");
        }

        repo.deleteById(Long.valueOf(id));
        preferencesService.recalcularPreferences(c.getUser());
    }

    public List<ClotheResponseDTO> getClothesForProfile(int userId) {
        return repo.findByUserId(userId).stream()
                .map(c -> new ClotheResponseDTO(c.getId(), c.getImage_url()))
                .toList();
    }

    public ClotheDTO buscarPorId(int id) {
        Clothe c = repo.findById(id)
                .orElseThrow(() -> new InvalidClotheException("Prenda no encontrada"));

        ClotheDTO dto = new ClotheDTO();
        dto.setName(c.getName());
        dto.setFitId(c.getFitId());
        dto.setImage_url(c.getImage_url());
        dto.setImages(c.getImages());
        dto.setMaterialId(c.getMaterialId());
        dto.setSizeId(c.getSizeId());
        dto.setTypeId(c.getTypeId());
        // --> Se toman los colores y la preferencia de la prenda guardada (antes se leían del DTO vacío y tiraba 500)
        dto.setColorIds(c.getColorIds() == null ? List.of()
                : c.getColorIds().stream().map(col -> (long) col.getId()).toList());
        dto.setPreferenceLevel(c.getPreferenceLevel());
        return dto;
    }

    public List<Clothe> listarPorUserId(int userId) {
        return repo.findByUserId(userId);
    }


    public List<Clothe> filtrar(int userId, Integer typeId, Integer sizeId,
                                Integer materialId, Integer fitId,
                                List<Long> colorIds, // Este es el ID que viene del Frontend
                                Integer preferenceLevel, String name) {

        List<Clothe> todasLasPrendas = repo.findByUserId(userId);



        // 2. LOG DE INSPECCIÓN (El "Join local" visual)
        System.out.println("--- LISTA COMPLETA ANTES DE FILTRAR ---");
        for (Clothe c : todasLasPrendas) {
            String nombresColores = c.getColorIds().stream()
                    .map(color -> color.getName())
                    .collect(Collectors.joining(", "));
            System.out.println("Prenda: " + c.getName() + " | Colores: [" + nombresColores + "]");
        }
        System.out.println("---------------------------------------");
        return todasLasPrendas.stream()
                .filter(c -> typeId == null || c.getTypeId() == typeId)
                .filter(c -> sizeId == null || c.getSizeId() == sizeId)
                .filter(c -> materialId == null || c.getMaterialId() == materialId)
                .filter(c -> fitId == null || c.getFitId() == fitId)
                .filter(c -> preferenceLevel == null || c.getPreferenceLevel() == preferenceLevel)
                .filter(c -> name == null || c.getName().toLowerCase().contains(name.toLowerCase()))
                .filter(c -> {
                    if (colorIds == null || colorIds.isEmpty()) return true;

                    return c.getColorIds().stream().anyMatch(color -> {
                        long idPrenda = (long) color.getId();
                        boolean esIgual = colorIds.contains(idPrenda);
                        return esIgual;
                    });
                }).collect(Collectors.toList());
}
}