package com.virtualwardrobe.backend.models.tryon;

import com.virtualwardrobe.backend.models.tryon.dto.TryOnRequestDTO;
import com.virtualwardrobe.backend.models.tryon.dto.TryOnResponseDTO;
import com.virtualwardrobe.backend.security.JwtUtil;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

// Prueba virtual de outfits: foto del usuario + prendas del ropero -> imagen generada por IA.
@RestController
@RequestMapping("/try-on")
public class TryOnController {

    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private TryOnService service;

    // Crea la prueba y responde enseguida (202). El resultado se genera en segundo plano.
    @PostMapping
    public ResponseEntity<TryOnResponseDTO> crear(
            @RequestBody @Valid TryOnRequestDTO dto,
            @RequestHeader("Authorization") String authHeader) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(service.crear(dto, userId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<TryOnResponseDTO> buscar(
            @PathVariable int id,
            @RequestHeader("Authorization") String authHeader) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        return ResponseEntity.ok(service.buscar(id, userId));
    }

    @GetMapping("/my")
    public ResponseEntity<List<TryOnResponseDTO>> listar(
            @RequestHeader("Authorization") String authHeader) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        return ResponseEntity.ok(service.listar(userId));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(
            @PathVariable int id,
            @RequestHeader("Authorization") String authHeader) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        service.eliminar(id, userId);
        return ResponseEntity.noContent().build();
    }
}
