package br.com.pontoeletronico.dominio;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ColaboradorRepository extends JpaRepository<Colaborador, UUID> {

    Optional<Colaborador> findByIdAndEmpresaId(UUID id, UUID empresaId);

    Optional<Colaborador> findByUsuarioId(UUID usuarioId);

    List<Colaborador> findByEmpresaIdOrderByMatricula(UUID empresaId);

    boolean existsByEmpresaIdAndMatricula(UUID empresaId, String matricula);

    Optional<Colaborador> findByEmpresaIdAndMatricula(UUID empresaId, String matricula);

    List<Colaborador> findByEmpresaIdAndGestorIdOrderByMatricula(UUID empresaId, UUID gestorId);
}
