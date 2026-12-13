package com.virtualwardrobe.backend.models.tryon.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.virtualwardrobe.backend.models.tryon.GarmentCategory;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Iterator;
import java.util.stream.Stream;

// Cliente del Space de Hugging Face "levihsu/OOTDiffusion" (prueba virtual gratuita).
//
// Usa la API HTTP de Gradio en dos pasos:
//   1. POST /gradio_api/call/process_dc  -> devuelve un event_id
//   2. GET  /gradio_api/call/process_dc/{event_id} -> stream (SSE) que termina con "event: complete" o "event: error"
//
// El modelo aplica UNA prenda por llamada. Para un outfit se encadena: el resultado de una llamada
// es la "persona" de la siguiente.
@Component
public class HuggingFaceTryOnClient {

    @Value("${tryon.space-url}")
    private String spaceUrl;

    // Token gratuito de Hugging Face: da más cuota de GPU. Sin token funciona, pero con muy poca cuota.
    @Value("${huggingface.token:}")
    private String hfToken;

    private static final String ENDPOINT = "process_dc";
    private static final Duration GENERATION_TIMEOUT = Duration.ofMinutes(5);

    private HttpClient httpClient;
    private ObjectMapper objectMapper;

    @PostConstruct
    public void init() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(20))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        this.objectMapper = new ObjectMapper();
    }

    // Archivo tal como lo maneja Gradio. "path" puede ser una URL pública o un archivo del propio Space.
    public record GradioFile(String path, String url) {
        public static GradioFile fromUrl(String url) {
            return new GradioFile(url, url);
        }
    }

    // Aplica una prenda sobre la persona y devuelve la imagen generada (alojada temporalmente en el Space).
    public GradioFile applyGarment(GradioFile person, String garmentImageUrl, GarmentCategory category) {
        String eventId = startJob(person, GradioFile.fromUrl(garmentImageUrl), category);
        JsonNode output = waitForResult(eventId);
        return extractImage(output);
    }

    // Descarga una imagen generada por el Space.
    public byte[] download(String fileUrl) {
        try {
            HttpRequest request = authorized(HttpRequest.newBuilder(URI.create(fileUrl)))
                    .timeout(Duration.ofSeconds(60))
                    .GET()
                    .build();
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() != 200) {
                throw new RuntimeException("No se pudo descargar la imagen generada (HTTP " + response.statusCode() + ")");
            }
            return response.body();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Se interrumpió la descarga de la imagen generada", e);
        } catch (java.io.IOException e) {
            throw new RuntimeException("No se pudo descargar la imagen generada: " + e.getMessage(), e);
        }
    }

    private String startJob(GradioFile person, GradioFile garment, GarmentCategory category) {
        ArrayNode data = objectMapper.createArrayNode()
                .add(fileNode(person))
                .add(fileNode(garment))
                .add(category.getLabel())
                .add(1)   // cantidad de imágenes
                .add(20)  // pasos de inferencia
                .add(2)   // guidance scale
                .add(42); // seed fija: mismo input -> mismo resultado
        ObjectNode body = objectMapper.createObjectNode();
        body.set("data", data);

        try {
            HttpRequest request = authorized(HttpRequest.newBuilder(URI.create(apiBase() + "/call/" + ENDPOINT)))
                    .timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body.toString()))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new RuntimeException("El servicio de prueba virtual no está disponible (HTTP "
                        + response.statusCode() + "). Probá de nuevo en unos minutos.");
            }
            JsonNode json = objectMapper.readTree(response.body());
            if (!json.hasNonNull("event_id")) {
                throw new RuntimeException("Respuesta inesperada del servicio de prueba virtual");
            }
            return json.get("event_id").asText();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Se interrumpió la prueba virtual", e);
        } catch (java.io.IOException e) {
            throw new RuntimeException("No se pudo conectar con el servicio de prueba virtual: " + e.getMessage(), e);
        }
    }

    // Lee el stream de eventos hasta que la generación termina.
    private JsonNode waitForResult(String eventId) {
        try {
            HttpRequest request = authorized(HttpRequest.newBuilder(URI.create(apiBase() + "/call/" + ENDPOINT + "/" + eventId)))
                    .timeout(GENERATION_TIMEOUT)
                    .GET()
                    .build();
            HttpResponse<Stream<String>> response = httpClient.send(request, HttpResponse.BodyHandlers.ofLines());

            try (Stream<String> lines = response.body()) {
                String event = null;
                Iterator<String> it = lines.iterator();
                while (it.hasNext()) {
                    String line = it.next();
                    if (line.startsWith("event:")) {
                        event = line.substring(6).trim();
                    } else if (line.startsWith("data:")) {
                        String payload = line.substring(5).trim();
                        if ("complete".equals(event)) {
                            return objectMapper.readTree(payload);
                        }
                        if ("error".equals(event)) {
                            throw new RuntimeException(friendlyError(payload));
                        }
                    }
                }
            }
            throw new RuntimeException("El servicio de prueba virtual cortó la conexión sin devolver un resultado");
        } catch (java.net.http.HttpTimeoutException e) {
            throw new RuntimeException("La prueba virtual tardó demasiado. Probá de nuevo en unos minutos.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException("Se interrumpió la prueba virtual", e);
        } catch (java.io.IOException e) {
            throw new RuntimeException("Error leyendo la respuesta del servicio de prueba virtual: " + e.getMessage(), e);
        }
    }

    // La salida es una galería: [[{"image": {path, url, ...}, "caption": null}]]
    private GradioFile extractImage(JsonNode output) {
        JsonNode node = output;
        while (node != null && node.isArray() && !node.isEmpty()) {
            node = node.get(0);
        }
        if (node != null && node.has("image")) {
            node = node.get("image");
        }
        if (node == null || !node.hasNonNull("url")) {
            throw new RuntimeException("El servicio de prueba virtual no devolvió ninguna imagen");
        }
        String path = node.hasNonNull("path") ? node.get("path").asText() : node.get("url").asText();
        return new GradioFile(path, node.get("url").asText());
    }

    private String friendlyError(String payload) {
        String detail = null;
        try {
            JsonNode json = objectMapper.readTree(payload);
            if (json != null && json.hasNonNull("error")) detail = json.get("error").asText();
        } catch (Exception ignored) {
            // payload no era JSON
        }
        System.err.println("Prueba virtual - error del Space: " + payload);
        if (detail != null && detail.toLowerCase().contains("quota")) {
            return "Se agotó la cuota gratuita de GPU de Hugging Face. Esperá unos minutos y probá de nuevo.";
        }
        return "El servicio de prueba virtual no pudo procesar las imágenes. "
                + "Probá con otra foto (de frente y de cuerpo entero) o en unos minutos.";
    }

    private ObjectNode fileNode(GradioFile file) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("path", file.path());
        node.put("url", file.url());
        node.set("meta", objectMapper.createObjectNode().put("_type", "gradio.FileData"));
        return node;
    }

    private HttpRequest.Builder authorized(HttpRequest.Builder builder) {
        if (hfToken != null && !hfToken.isBlank()) {
            builder.header("Authorization", "Bearer " + hfToken.trim());
        }
        return builder;
    }

    private String apiBase() {
        String base = spaceUrl.endsWith("/") ? spaceUrl.substring(0, spaceUrl.length() - 1) : spaceUrl;
        return base + "/gradio_api";
    }
}
