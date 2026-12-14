package com.virtualwardrobe.backend.models.tryon;

import com.virtualwardrobe.backend.models.user.User;
import jakarta.persistence.*;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

// Una prueba virtual: la foto del usuario + las prendas elegidas -> imagen generada.
@Entity
@Table(name = "try_on")
@Data
@NoArgsConstructor
public class TryOn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "try_on_id")
    private int id;

    @ManyToOne
    @JoinColumn(name = "user_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private User user;

    @Column(name = "person_image_url", length = 1000)
    private String personImageUrl;

    @Column(name = "result_image_url", length = 1000)
    private String resultImageUrl;

    @Enumerated(EnumType.STRING)
    @Column(name = "status")
    private TryOnStatus status;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;

    // Cuántas prendas ya se aplicaron (para mostrar "prenda 1 de 2")
    @Column(name = "completed_steps")
    private int completedSteps;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    // Prendas en el orden en que se aplican (primero arriba, después abajo)
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "try_on_garments", joinColumns = @JoinColumn(name = "try_on_id"))
    @OrderColumn(name = "position")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private List<TryOnGarment> garments = new ArrayList<>();
}
