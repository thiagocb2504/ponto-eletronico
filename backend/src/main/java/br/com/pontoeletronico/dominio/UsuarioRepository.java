package br.com.pontoeletronico.dominio;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface UsuarioRepository extends JpaRepository<Usuario, UUID> {

    @Query("select u from Usuario u where lower(u.email) = lower(:email)")
    Optional<Usuario> buscarPorEmail(String email);

    boolean existsByEmailIgnoreCase(String email);

    Optional<Usuario> findByIdAndEmpresaId(UUID id, UUID empresaId);

    List<Usuario> findByEmpresaId(UUID empresaId);
}
