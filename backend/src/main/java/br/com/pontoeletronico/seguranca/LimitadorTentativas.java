package br.com.pontoeletronico.seguranca;

import br.com.pontoeletronico.api.ErroApi;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Bloqueia a chave (e-mail, serial do dispositivo, usuário) após 5 falhas em 15 minutos. Guardado no banco
 * ({@code tentativa_login}), então vale com várias instâncias atrás do balanceador. Cada escrita roda na própria
 * transação: a falha fica gravada mesmo quando o login devolve erro (e a transação do login é desfeita).
 */
@Component
public class LimitadorTentativas {

    static final int MAXIMO_FALHAS = 5;
    static final Duration JANELA = Duration.ofMinutes(15);

    private final JdbcClient jdbc;
    private final Clock relogio;
    private final TransactionTemplate propria;

    public LimitadorTentativas(JdbcClient jdbc, Clock relogio, PlatformTransactionManager transacoes) {
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.propria = new TransactionTemplate(transacoes);
        this.propria.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public void verificar(String chave) {
        Instant limite = relogio.instant().minus(JANELA);
        boolean bloqueado = Boolean.TRUE.equals(propria.execute(s -> jdbc.sql("""
                        select count(*) from tentativa_login
                        where chave = :chave and falhas >= :maximo and inicio >= :limite
                        """)
                .param("chave", chave).param("maximo", MAXIMO_FALHAS).param("limite", utc(limite))
                .query(Long.class).single() > 0));
        if (bloqueado) {
            throw ErroApi.muitasTentativas();
        }
    }

    public void registrarFalha(String chave) {
        Instant agora = relogio.instant();
        propria.executeWithoutResult(s -> jdbc.sql("""
                        insert into tentativa_login (chave, inicio, falhas) values (:chave, :agora, 1)
                        on conflict (chave) do update set
                            falhas = case when tentativa_login.inicio < :limite then 1 else tentativa_login.falhas + 1 end,
                            inicio = case when tentativa_login.inicio < :limite then :agora else tentativa_login.inicio end
                        """)
                .param("chave", chave).param("agora", utc(agora)).param("limite", utc(agora.minus(JANELA)))
                .update());
    }

    public void registrarSucesso(String chave) {
        propria.executeWithoutResult(s -> jdbc.sql("delete from tentativa_login where chave = :chave")
                .param("chave", chave).update());
    }

    /** Limpa janelas vencidas (chamado de hora em hora pelo agendador). */
    public int limparVencidas() {
        Integer n = propria.execute(s -> jdbc.sql("delete from tentativa_login where inicio < :limite")
                .param("limite", utc(relogio.instant().minus(JANELA))).update());
        return n == null ? 0 : n;
    }

    private static OffsetDateTime utc(Instant i) {
        return OffsetDateTime.ofInstant(i, ZoneOffset.UTC);
    }
}
