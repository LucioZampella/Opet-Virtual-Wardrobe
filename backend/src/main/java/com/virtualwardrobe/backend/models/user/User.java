package com.virtualwardrobe.backend.models.user;

import com.fasterxml.jackson.annotation.JsonIgnore;


import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

//Funcion de Lombok que genera un getter, setter, toString, etc para
// todos los atributos que pongamos en la clase
//Los args lo que hacen es generar dos constructores, uno sin ningun atributo
// y otro con todos los atributos


@Data
@NoArgsConstructor
@AllArgsConstructor

@Entity

//Representa la tabla en la db

@Table(name = "usuarios")
public class User {
    @jakarta.persistence.Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)

    @Column

    private int id;

    @NotBlank(message = "Debe ingresar un username") //-> Se fija que el atributo tenga caracteres validos, si no es asi, muestra el mensaje
    private String username;

    @JsonIgnore // --> nunca se expone el email en las respuestas
    @NotBlank(message = "Debe ingresar un correo electrónico")
    private String email;

    @JsonIgnore // --> nunca se expone el hash de la contraseña
    @NotBlank(message = "Debe ingresar una contraseña")
    private String password;

    @NotBlank(message = "El nombre no puede estar vacío")
    private String name;

    @NotBlank(message = "El apellido no puede estar vacío")
    @Column(name = "last_name")
    private String lastName;

    @Column (name= "isPrivate")
    private boolean isPrivate;

    private String avatar_url;

    private String bio;

    @JsonIgnore // --> la ubicación del usuario es privada
    private Double latitude;

    @JsonIgnore
    private Double longitude;


}