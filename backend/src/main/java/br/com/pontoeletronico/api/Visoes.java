package br.com.pontoeletronico.api;

import br.com.pontoeletronico.dominio.Ajuste;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.Dispositivo;
import br.com.pontoeletronico.dominio.OrigemRegistro;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.SistemaOperacional;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.jornada.TipoRegistro;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

/** Formas de saída da API. Entidades nunca são serializadas direto (evita vazar hash e campos internos). */
public final class Visoes {

    private Visoes() {
    }

    /** @param desconsiderado anulada por ajuste aprovado: aparece no espelho, mas não conta no cálculo. */
    public record RegistroVisao(UUID id, TipoRegistro tipo, Instant momento, Instant recebidoEm,
                                OrigemRegistro origem, UUID ajusteId, boolean desconsiderado) {
        public static RegistroVisao de(RegistroPonto r, boolean desconsiderado) {
            return new RegistroVisao(r.getId(), r.getTipo(), r.getMomento(), r.getRecebidoEm(), r.getOrigem(),
                    r.getAjusteId(), desconsiderado);
        }

        public static java.util.List<RegistroVisao> de(br.com.pontoeletronico.servico.PontoService.Listagem l) {
            return l.registros().stream().map(r -> de(r, l.desconsiderados().contains(r.getId()))).toList();
        }
    }

    public record ColaboradorVisao(UUID id, UUID usuarioId, String nome, String email, String perfil,
                                   String matricula, String cargo, LocalDate dataAdmissao,
                                   LocalDate dataDesligamento, int cargaDiariaMinutos, String diasTrabalho,
                                   LocalTime entradaPrevista, boolean ativo, boolean facial) {
        public static ColaboradorVisao de(Colaborador c, Usuario u, boolean facial) {
            return new ColaboradorVisao(c.getId(), u.getId(), u.getNome(), u.getEmail(), u.getPerfil().name(),
                    c.getMatricula(), c.getCargo(), c.getDataAdmissao(), c.getDataDesligamento(),
                    c.getCargaDiariaMinutos(), c.getDiasTrabalho(), c.getEntradaPrevista(), u.isAtivo(), facial);
        }
    }

    public record DispositivoVisao(UUID id, UUID colaboradorId, SistemaOperacional sistema, String serial,
                                   Instant ultimoHeartbeat, boolean ativo) {
        public static DispositivoVisao de(Dispositivo d) {
            return new DispositivoVisao(d.getId(), d.getColaboradorId(), d.getSistema(), d.getSerial(),
                    d.getUltimoHeartbeat(), d.isAtivo());
        }
    }

    /** Em desconsideração, traz tipo e momento da marcação afetada para o RH decidir sem outra consulta. */
    public record AjusteVisao(UUID id, UUID colaboradorId, Ajuste.Tipo tipo, UUID registroId,
                              TipoRegistro registroTipo, Instant registroMomento, TipoRegistro novoTipo,
                              Instant novoMomento, String justificativa, Ajuste.Status status, Instant solicitadoEm,
                              UUID decididoPor, Instant decididoEm, String motivoDecisao) {
        public static AjusteVisao de(Ajuste a) {
            return de(a, null);
        }

        public static AjusteVisao de(Ajuste a, RegistroPonto registro) {
            return new AjusteVisao(a.getId(), a.getColaboradorId(), a.getTipo(), a.getRegistroId(),
                    registro == null ? null : registro.getTipo(), registro == null ? null : registro.getMomento(),
                    a.getNovoTipo(), a.getNovoMomento(), a.getJustificativa(), a.getStatus(), a.getSolicitadoEm(),
                    a.getDecididoPor(), a.getDecididoEm(), a.getMotivoDecisao());
        }
    }
}
