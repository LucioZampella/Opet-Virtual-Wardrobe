package com.virtualwardrobe.backend.models.friends.CRUD;

import com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException;
import com.virtualwardrobe.backend.models.notification.CRUD.NotificationService;
import com.virtualwardrobe.backend.models.user.User;
import com.virtualwardrobe.backend.security.JwtUtil;
import org.apache.coyote.Response;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/friends")
public class FriendController {

    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private FriendsService service;

    @GetMapping
    public ResponseEntity<List<User>> getAllFriendsOfUser(
            @RequestHeader("Authorization") String authHeader) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        return  ResponseEntity.ok(service.findAllFriendsOfUser(userId));
    }
    @PostMapping("/follow")
    public ResponseEntity<?> createFollower(
            @RequestHeader("Authorization") String authHeader,
            @RequestBody FollowRequest body) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        // --> El que sigue siempre es el usuario logueado, no se puede seguir en nombre de otro
        if (body.getFollowerId() != userId) {
            throw new UnauthorizedActionException("No podés seguir a alguien en nombre de otro usuario");
        }
        service.create(userId, body.getFollowingId());
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/unfollow")
    public ResponseEntity<?> deleteFollower(
            @RequestHeader("Authorization") String authHeader,
            @RequestParam int followerId,
            @RequestParam int followingId) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        // --> Solo pueden cortar la relación el que sigue (dejar de seguir) o el seguido (rechazar la solicitud)
        if (userId != followerId && userId != followingId) {
            throw new UnauthorizedActionException("No podés modificar un seguimiento ajeno");
        }
        service.reject(followerId, followingId);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/accept")
    public ResponseEntity<?> acceptFollower(
            @RequestHeader("Authorization") String authHeader,
            @RequestParam int followerId,
            @RequestParam int followingId) {
        int userId = jwtUtil.extraerUserId(authHeader.replace("Bearer ", ""));
        // --> Solo el usuario que recibió la solicitud puede aceptarla
        if (userId != followingId) {
            throw new UnauthorizedActionException("Solo el usuario que recibió la solicitud puede aceptarla");
        }
        service.accept(followerId, followingId);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/check")
    public ResponseEntity<Boolean> checkFollowing(
            @RequestParam int followerId,
            @RequestParam int followingId) {
        boolean result = service.isFollowing(followerId, followingId);
        return ResponseEntity.ok(result);
    }
    @GetMapping("/status")
    public ResponseEntity<?> getFollowStatus(
            @RequestParam int followerId,
            @RequestParam int followingId) {
        Optional<Follower> follower = service.findByFollowerIdAndFollowingId(followerId, followingId);
        if (follower.isEmpty()) return ResponseEntity.ok(Map.of("status", "none"));
        if (!follower.get().isStatus()) return ResponseEntity.ok(Map.of("status", "pending"));
        return ResponseEntity.ok(Map.of("status", "following"));
    }
    @GetMapping("/is-following")
    public ResponseEntity<Boolean> isFollowing(
            @RequestParam int followerId,
            @RequestParam int followingId) {
        return ResponseEntity.ok(service.isFollowing(followerId, followingId));
    }

    @GetMapping("/following")
    public ResponseEntity<List<Follower>> getFollowing(
            @RequestParam int user_id)
    {
                return ResponseEntity.ok(service.findAllFollowingOfUser(user_id));
    }

    @GetMapping ("/follower")
    public ResponseEntity<List<Follower>> getFollower(
            @RequestParam int user_id)
    {
        return ResponseEntity.ok(service.findAllFollowersOfUser(user_id));
    }




}
