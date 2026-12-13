package com.virtualwardrobe.backend.models.tryon;

import com.virtualwardrobe.backend.config.websocket.RealtimePublisher;
import com.virtualwardrobe.backend.models.tryon.client.CloudinaryUploader;
import com.virtualwardrobe.backend.models.tryon.client.HuggingFaceTryOnClient;
import com.virtualwardrobe.backend.models.tryon.client.HuggingFaceTryOnClient.GradioFile;
import com.virtualwardrobe.backend.models.tryon.dto.TryOnResponseDTO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

// Genera la prueba virtual en segundo plano: tarda entre 20 s y 1 min, así que el request HTTP
// responde enseguida y el resultado llega después (por WebSocket o consultando GET /try-on/{id}).
@Component
public class TryOnProcessor {

    @Autowired
    private TryOnRepositorie repo;
    @Autowired
    private HuggingFaceTryOnClient tryOnClient;
    @Autowired
    private CloudinaryUploader cloudinary;
    @Autowired
    private RealtimePublisher publisher;

    @Async
    public void process(int tryOnId) {
        TryOn tryOn = repo.findById(tryOnId).orElse(null);
        if (tryOn == null) return;

        try {
            // Se aplican las prendas de a una: el resultado de cada paso es la persona del siguiente.
            GradioFile current = GradioFile.fromUrl(tryOn.getPersonImageUrl());
            for (TryOnGarment garment : tryOn.getGarments()) {
                current = tryOnClient.applyGarment(current, garment.getImageUrl(), garment.getCategory());
                tryOn.setCompletedSteps(tryOn.getCompletedSteps() + 1);
                tryOn = repo.save(tryOn);
                notifyUser(tryOn);
            }

            byte[] image = tryOnClient.download(current.url());
            String resultUrl = cloudinary.upload(image, mimeTypeOf(current.url()));

            tryOn.setResultImageUrl(resultUrl);
            tryOn.setStatus(TryOnStatus.DONE);
        } catch (Exception e) {
            System.err.println("Prueba virtual " + tryOnId + " falló: " + e.getMessage());
            tryOn.setStatus(TryOnStatus.FAILED);
            tryOn.setErrorMessage(e.getMessage() != null ? e.getMessage() : "Error inesperado en la prueba virtual");
        }

        tryOn = repo.save(tryOn);
        notifyUser(tryOn);
    }

    private void notifyUser(TryOn tryOn) {
        publisher.sendToUser(tryOn.getUser().getId(), RealtimePublisher.TRYON_QUEUE, TryOnResponseDTO.from(tryOn));
    }

    private String mimeTypeOf(String url) {
        String lower = url.toLowerCase();
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        return "image/webp";
    }
}
