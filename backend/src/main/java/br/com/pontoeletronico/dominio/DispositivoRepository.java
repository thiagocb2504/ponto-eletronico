package br.com.pontoeletronico.dominio;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DispositivoRepository extends JpaRepository<Dispositivo, UUID> {

    Optional<Dispositivo> findBySerial(String serial);

    boolean existsBySerial(String serial);

    List<Dispositivo> findByEmpresaId(UUID empresaId);

    List<Dispositivo> findByColaboradorIdAndAtivoTrue(UUID colaboradorId);
}
