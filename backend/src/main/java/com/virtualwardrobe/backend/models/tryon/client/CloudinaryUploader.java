package com.virtualwardrobe.backend.models.tryon.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

// Sube imágenes a Cloudinary con el mismo "upload preset" sin firma que usa el frontend.
// Se usa para guardar el resultado de la prueba virtual, porque las imágenes del Space se borran solas.
@Component
public class CloudinaryUploader {

    @Value("${cloudinary.cloud-name}")
    private String cloudName;

    @Value("${cloudinary.upload-preset}")
    private String uploadPreset;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(20))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();

    public String upload(byte[] image, String mimeType) {
        String dataUri = "data:" + mimeType + ";base64," + Base64.getEncoder().encodeToString(image);
        String form = "file=" + URLEncoder.encode(dataUri, StandardCharsets.UTF_8)
                + "&upload_preset=" + URLEncoder.encode(uploadPreset, StandardCharsets.UTF_8);

        try {
            HttpRequest request = HttpRequest.newBuilder(
                            URI.create("https://api.cloudinary.com/v1_1/" + cloudName + "/image/upload"))
                    .timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            JsonNode json = objectMapper.readTree(response.body());
            if (response.statusCode() != 200 || !json.hasNonNull("secure_url")) {
                String msg = json.path("error").path("message").asText("HTTP " + response.statusCode());
                throw new RuntimeException("No se pudo guardar la imagen generada: " + msg);
            }
            return json.get("secure_url").asText();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Se interrumpió la subida de la imagen generada", e);
        } catch (java.io.IOException e) {
            throw new RuntimeException("No se pudo guardar la imagen generada: " + e.getMessage(), e);
        }
    }
}
