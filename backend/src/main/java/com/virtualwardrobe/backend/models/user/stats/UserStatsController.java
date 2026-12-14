package com.virtualwardrobe.backend.models.user.stats;

import com.virtualwardrobe.backend.models.user.stats.dto.UserStatsDTO;
import com.virtualwardrobe.backend.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/stats")
@RequiredArgsConstructor
public class UserStatsController {

    @Autowired
    private UserStatsService statsService;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private com.virtualwardrobe.backend.models.user.UserRepositorie userRepositorie;

    @Autowired
    private com.virtualwardrobe.backend.models.friends.CRUD.FriendsService friendsService;

    @GetMapping("/user/{userId}")
    public ResponseEntity<UserStatsDTO> getStats(
            @PathVariable int userId,
            @RequestHeader("Authorization") String authHeader
    ) {
        int viewerId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        // --> Se devuelven las stats del usuario pedido, respetando si la cuenta es privada
        com.virtualwardrobe.backend.models.user.User owner = userRepositorie.findById(userId)
                .orElseThrow(() -> new RuntimeException("Error 404: Usuario no encontrado"));
        if (!friendsService.puedeVerContenido(viewerId, owner)) {
            throw new com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException("Esta cuenta es privada");
        }
        return ResponseEntity.ok(statsService.getUserStats(userId));
    }
}
