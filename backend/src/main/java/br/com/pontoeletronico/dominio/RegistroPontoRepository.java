package br.com.pontoeletronico.dominio;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface RegistroPontoRepository extends JpaRepository<RegistroPonto, UUID> {

    List<RegistroPonto> findByEmpresaIdAndColaboradorIdAndMomentoGreaterThanEqualAndMomentoLessThanOrderByMomento(
            UUID empresaId, UUID colaboradorId, Instant de, Instant ate);

    /** Marcações válidas: exclui as anuladas por ajuste de desconsideração aprovado. */
    @Query("""
            select r from RegistroPonto r
            where r.empresaId = :empresaId and r.colaboradorId = :colaboradorId
              and r.momento >= :de and r.momento < :ate
              and not exists (
                select 1 from Ajuste a
                where a.registroId = r.id
                  and a.tipo = br.com.pontoeletronico.dominio.Ajuste.Tipo.DESCONSIDERACAO
                  and a.status = br.com.pontoeletronico.dominio.Ajuste.Status.APROVADO)
            order by r.momento
            """)
    List<RegistroPonto> marcacoesValidas(UUID empresaId, UUID colaboradorId, Instant de, Instant ate);

    /** Última marcação de cada colaborador desde um instante (status em tempo real, RF07). */
    @Query(value = """
            select distinct on (colaborador_id) *
            from registro_ponto
            where empresa_id = :empresaId and momento >= :desde
            order by colaborador_id, momento desc
            """, nativeQuery = true)
    List<RegistroPonto> ultimasPorColaborador(UUID empresaId, Instant desde);
}
