package com.virtualwardrobe.backend.models.user.userServices;

import com.virtualwardrobe.backend.exceptions.UserException.InvalidUserException;
import com.virtualwardrobe.backend.exceptions.AuthorizationException.UnauthorizedActionException;
import com.virtualwardrobe.backend.models.notification.facade.NotificationFacade;
import com.virtualwardrobe.backend.models.user.User;
import com.virtualwardrobe.backend.models.user.UserRepositorie;
import com.virtualwardrobe.backend.models.user.response.LoginResponse;
import com.virtualwardrobe.backend.models.user.response.UserResponseDTO;
import com.virtualwardrobe.backend.models.user.userDTO.*;
import com.virtualwardrobe.backend.security.CustomUserDetails;
import com.virtualwardrobe.backend.security.JwtUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service

public class UserService {

//  Es el encargado de la logica. Aca verificare las condiciones que quiero que se cumplan

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    @Autowired
    private UserRepositorie repo;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private UserDetailsServiceimp userDetailsService;

    @Autowired
    private NotificationFacade notificationFacade;

    public void crear(UserDTO dto) {
        validarTodasLasLongitudes(dto);

        if (repo.findByEmail(dto.getEmail()).isPresent()) {
            throw new InvalidUserException("Email ya existente");
        }

        if (repo.findByUsername(dto.getUsername()).isPresent()) {
            throw new InvalidUserException("Username ya existente");
        }

        User user = new User();
        user.setUsername(dto.getUsername().trim());
        user.setEmail(dto.getEmail().trim().toLowerCase());
        user.setPassword(passwordEncoder.encode(dto.getPassword()));
        user.setName(dto.getName());
        user.setLastName(dto.getLastName());
        user.setLatitude(dto.getLatitude());
        user.setLongitude(dto.getLongitude());

        // 1. Guardamos primero para que la DB genere el ID autoincremental
        User usuarioGuardado = repo.save(user);

        // 2. Ahora que usuarioGuardado.getId() tiene un ID real (ej: 14), notificamos
        notificationFacade.notificate(
                usuarioGuardado.getId(),
                usuarioGuardado.getId(),
                "CREATE",
                "Your account has been created"
        );
    }

    public void modificar(int id, UpdateUserDTO user, String usernameFromToken) {

        User u = repo.findById(id).orElseThrow(() -> new InvalidUserException("usuario no encontrado"));

        if (!u.getUsername().equals(usernameFromToken)) {
            throw new UnauthorizedActionException("No tenés permiso para editar este usuario");
        }
        validarTodasLasLongitudesUpdate(user);
        u.setName(user.getName());
        u.setLastName(user.getLastName());u.setBio(user.getBio());
        u.setAvatar_url(user.getAvatar_url());
        repo.save(u);
    }

    @org.springframework.transaction.annotation.Transactional
    public void eliminar(int id,String usernameFromToken) {
        User u = repo.findById(id)
                .orElseThrow(() -> new InvalidUserException(" usuario no encontrado"));

        if (!u.getUsername().equals(usernameFromToken)) {
            throw new UnauthorizedActionException("No tenés permiso para eliminar este usuario");
        }
        borrarDatosDelUsuario(id);
        repo.deleteById(id);
    }

    // --> Borra todo lo que depende del usuario, en orden, para que no fallen las claves foráneas.
    //     Las compras/pagos no se tocan: son historial y no tienen FK a estas tablas.
    private void borrarDatosDelUsuario(int id) {
        String misPrendas = "(SELECT clothes_id FROM clothes WHERE user_id = ?)";
        String misOutfits = "(SELECT outfit_id FROM outfit WHERE user_id = ?)";
        String misPublicaciones = "(SELECT listing_id FROM store_listing WHERE seller_id = ? OR clothes_id IN " + misPrendas + ")";
        String misChats = "(SELECT conversation_id FROM conversation WHERE buyer_id = ? OR seller_id = ? OR listing_id IN " + misPublicaciones + ")";

        jdbcTemplate.update("DELETE FROM message WHERE conversation_id IN " + misChats, id, id, id, id);
        jdbcTemplate.update("DELETE FROM conversation WHERE buyer_id = ? OR seller_id = ? OR listing_id IN " + misPublicaciones, id, id, id, id);
        jdbcTemplate.update("DELETE FROM store_listing WHERE seller_id = ? OR clothes_id IN " + misPrendas, id, id);
        jdbcTemplate.update("DELETE FROM posts WHERE user_id = ? OR clothe_id IN " + misPrendas + " OR outfit_id IN " + misOutfits, id, id, id);
        jdbcTemplate.update("DELETE FROM outfit_items WHERE outfit_id IN " + misOutfits + " OR clothes_id IN " + misPrendas, id, id);
        jdbcTemplate.update("DELETE FROM outfit WHERE user_id = ?", id);
        jdbcTemplate.update("DELETE FROM clothe_colours WHERE clothes_id IN " + misPrendas, id);
        jdbcTemplate.update("DELETE FROM clothe_images WHERE clothes_id IN " + misPrendas, id);
        jdbcTemplate.update("DELETE FROM clothes WHERE user_id = ?", id);
        jdbcTemplate.update("DELETE FROM try_on_garments WHERE try_on_id IN (SELECT try_on_id FROM try_on WHERE user_id = ?)", id);
        jdbcTemplate.update("DELETE FROM try_on WHERE user_id = ?", id);
        jdbcTemplate.update("DELETE FROM user_preferences WHERE user_id = ?", id);
        jdbcTemplate.update("DELETE FROM follower WHERE follower_id = ? OR following_id = ?", id, id);
        jdbcTemplate.update("DELETE FROM notification WHERE user_id = ? OR actor_id = ?", id, id);
    }

    public void makePrivate(int id) {
        User u = repo.findById(id)
                .orElseThrow(() -> new InvalidUserException("usuario no encontrado"));

        u.setPrivate(!u.isPrivate()); // toggle: si es true lo pone false y viceversa
        repo.save(u); // faltaba esto
    }

    public UserResponseDTO buscarPorId(int id) {
        User user = repo.findById(id)
                .orElseThrow(() -> new InvalidUserException("usuario no encontrado"));
        UserResponseDTO dto = new UserResponseDTO();
        dto.setId(user.getId());
        dto.setName(user.getName());
        dto.setLastName(user.getLastName());
        dto.setUsername(user.getUsername());
        dto.setBio(user.getBio());
        dto.setAvatar_url(user.getAvatar_url());
        dto.setIsPrivate(user.isPrivate());
        return dto;
    }


    public List<User> listarTodos() {
        return repo.findAll();
    }



    public LoginResponse login(LoginRequestDTO loginDTO) {

        // Si el username no existe, loadUserByUsername ya lanza UsernameNotFoundException
        CustomUserDetails userDetails = userDetailsService.loadUserByUsername(loginDTO.getUsername());

        // Si la contraseña no coincide, lanzás vos la excepción
        if (!passwordEncoder.matches(loginDTO.getPassword(), userDetails.getPassword())) {
            throw new BadCredentialsException("Contraseña incorrecta");
        }

        String token = jwtUtil.generateToken(loginDTO.getUsername(),userDetails.getId());
        // no hace falta tirar una expceion pq loadByUsername ya lo tira


        return new LoginResponse(userDetails.getId(), token);
    }

    // -----------------------------------Funciones privadas ----------------------------------------//

    //funcion privada que me chequea todas las longitudes
    private void validarTodasLasLongitudes(UserDTO u){
        validarLongitud(u.getUsername(),"Username",0,255);
        validarLongitud(u.getEmail(),"Email",0,255);
        validarLongitud(u.getPassword(),"Password",0,255);
        validarLongitud(u.getName(),"Name",0,255);
        validarLongitud(u.getLastName(),"Last Name",0,255);
    }
    private void validarTodasLasLongitudesUpdate(UpdateUserDTO u){
        validarLongitud(u.getBio(),"Bio",0,500);
        validarLongitud(u.getName(),"Name",0,255);
        validarLongitud(u.getLastName(),"Last Name",0,255);
    }

    // funciones privada que me valida la longitud de mis campos
    private void validarLongitud(String campo, String nombreCampo, int min, int max) {

        if (campo == null) {
            return;
        }
        if (campo.length() < min || campo.length() > max) {
            throw new RuntimeException("Error 400: " + nombreCampo + " debe tener entre " + min + " y " + max + " caracteres");
        }
    }
    public List<UsuarioSearchDTO> buscarUsuarios(String query) {
        return repo.searchByUsernameOrName(query)
                .stream()
                .map(u -> new UsuarioSearchDTO(u.getId(), u.getUsername(), u.getName(), u.getAvatar_url()))
                .toList();
    }
}
