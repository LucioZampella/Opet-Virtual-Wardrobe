package com.virtualwardrobe.backend.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.Date;

@Component
public class JwtUtil {

    @Value("${jwt.secret}")
    private String password;

    public String generateToken(String username,int userId) {
        return Jwts.builder()
                .setSubject(username)
                .claim("userId", userId)
                .setIssuedAt(new Date())
                .setExpiration(new Date(System.currentTimeMillis() + 1000 * 60 * 60 * 10))
                .signWith(SignatureAlgorithm.HS256, password)
                .compact();

    }
    public Claims parseClaims(String token) {
        return Jwts.parser()
                .setSigningKey(password)
                .parseClaimsJws(token)
                .getBody();
    }

    public String extraerUsername(String token) {
        return parseClaims(token).getSubject();
    }
    public boolean validateToken(String token, String username) {
        Claims claims = parseClaims(token);
        return claims.getSubject().equals(username) && !claims.getExpiration().before(new Date());
    }

    public int extraerUserId(String token) {
        return parseClaims(token).get("userId", Integer.class);
    }
}
