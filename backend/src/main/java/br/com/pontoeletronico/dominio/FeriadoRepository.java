package br.com.pontoeletronico.dominio;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Feriados estaduais, municipais e da empresa (os nacionais são calculados em FeriadosNacionais). */
@Repository
public class FeriadoRepository {

    public enum Abrangencia { ESTADUAL, MUNICIPAL, EMPRESA }

    public record Feriado(UUID id, LocalDate data, String nome, Abrangencia abrangencia) {
    }

    private final JdbcClient jdbc;

    public FeriadoRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Feriado> entre(UUID empresaId, LocalDate de, LocalDate ate) {
        return jdbc.sql("""
                        select id, data, nome, abrangencia from feriado
                        where empresa_id = :empresa and data between :de and :ate order by data
                        """)
                .param("empresa", empresaId).param("de", de).param("ate", ate)
                .query((rs, i) -> new Feriado(Jdbc.uuid(rs, "id"), rs.getObject("data", LocalDate.class),
                        rs.getString("nome"), Abrangencia.valueOf(rs.getString("abrangencia"))))
                .list();
    }

    public boolean existe(UUID empresaId, LocalDate data) {
        return jdbc.sql("select count(*) from feriado where empresa_id = :empresa and data = :data")
                .param("empresa", empresaId).param("data", data).query(Long.class).single() > 0;
    }

    public UUID inserir(UUID empresaId, LocalDate data, String nome, Abrangencia abrangencia) {
        return jdbc.sql("""
                        insert into feriado (empresa_id, data, nome, abrangencia)
                        values (:empresa, :data, :nome, :abrangencia) returning id
                        """)
                .param("empresa", empresaId).param("data", data).param("nome", nome)
                .param("abrangencia", abrangencia.name())
                .query(UUID.class).single();
    }

    /** Feriado é configuração (não é registro de ponto): pode ser removido. */
    public boolean remover(UUID empresaId, UUID id) {
        return jdbc.sql("delete from feriado where id = :id and empresa_id = :empresa")
                .param("id", id).param("empresa", empresaId).update() == 1;
    }
}
