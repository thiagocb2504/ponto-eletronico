package br.com.pontoeletronico.dominio;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface CredencialRepository extends JpaRepository<Credencial, UUID> {

    Optional<Credencial> findByColaboradorIdAndTipoAndAtivoTrue(UUID colaboradorId, TipoCredencial tipo);

    List<Credencial> findByColaboradorIdAndAtivoTrue(UUID colaboradorId);

    /** Colaboradores da empresa com cadastro facial ativo (para o RH ver quem já cadastrou). */
    @Query("select c.colaboradorId from Credencial c where c.empresaId = :empresaId and c.ativo = true and c.tipo = br.com.pontoeletronico.dominio.TipoCredencial.FACIAL")
    java.util.Set<UUID> comFacialAtivo(UUID empresaId);

    /** LGPD: o template facial é eliminado (não só desativado) no desligamento. */
    @Modifying
    @Query("delete from Credencial c where c.colaboradorId = :colaboradorId and c.tipo = br.com.pontoeletronico.dominio.TipoCredencial.FACIAL")
    int eliminarTemplatesFaciais(UUID colaboradorId);
}
