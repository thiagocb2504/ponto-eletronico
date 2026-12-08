package br.com.pontoeletronico.dominio;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AjusteRepository extends JpaRepository<Ajuste, UUID> {

    Optional<Ajuste> findByIdAndEmpresaId(UUID id, UUID empresaId);

    List<Ajuste> findByEmpresaIdAndStatusOrderBySolicitadoEm(UUID empresaId, Ajuste.Status status);

    List<Ajuste> findByEmpresaIdAndColaboradorIdOrderBySolicitadoEmDesc(UUID empresaId, UUID colaboradorId);

    /** Marcações anuladas por desconsideração aprovada (continuam no banco, fora do cálculo). */
    @Query("""
            select a.registroId from Ajuste a
            where a.empresaId = :empresaId and a.colaboradorId = :colaboradorId
              and a.tipo = br.com.pontoeletronico.dominio.Ajuste.Tipo.DESCONSIDERACAO
              and a.status = br.com.pontoeletronico.dominio.Ajuste.Status.APROVADO
            """)
    Set<UUID> registrosDesconsiderados(UUID empresaId, UUID colaboradorId);
}
