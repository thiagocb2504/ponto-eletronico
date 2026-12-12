package br.com.pontoeletronico.api;

import br.com.pontoeletronico.dominio.Ajuste;
import br.com.pontoeletronico.dominio.AusenciaRepository;
import br.com.pontoeletronico.dominio.FechamentoRepository;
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
    /** @param nsr número sequencial do comprovante (Portaria 671/2021). */
    /** @param distanciaM no ponto pelo celular: distância até a área (−1 = sem localização); foraDaArea sinaliza */
    public record RegistroVisao(UUID id, TipoRegistro tipo, Instant momento, Instant recebidoEm,
                                OrigemRegistro origem, UUID ajusteId, boolean desconsiderado, Long nsr,
                                Boolean foraDaArea, Integer distanciaM) {
        public static RegistroVisao de(RegistroPonto r, boolean desconsiderado, Long nsr) {
            return de(r, desconsiderado, nsr, null);
        }

        public static RegistroVisao de(RegistroPonto r, boolean desconsiderado, Long nsr,
                                       br.com.pontoeletronico.dominio.LocalizacaoRepository.Conferencia area) {
            return new RegistroVisao(r.getId(), r.getTipo(), r.getMomento(), r.getRecebidoEm(), r.getOrigem(),
                    r.getAjusteId(), desconsiderado, nsr, area == null ? null : !area.dentro(),
                    area == null ? null : area.distanciaM());
        }

        public static java.util.List<RegistroVisao> de(br.com.pontoeletronico.servico.PontoService.Listagem l) {
            return l.registros().stream()
                    .map(r -> de(r, l.desconsiderados().contains(r.getId()), l.nsrs().get(r.getId()),
                            l.areas().get(r.getId())))
                    .toList();
        }
    }

    public record ColaboradorVisao(UUID id, UUID usuarioId, String nome, String email, String perfil,
                                   String matricula, String cargo, LocalDate dataAdmissao,
                                   LocalDate dataDesligamento, int cargaDiariaMinutos, String diasTrabalho,
                                   LocalTime entradaPrevista, boolean ativo, boolean facial, UUID gestorId,
                                   br.com.pontoeletronico.jornada.Escala escala, String escalaDescricao,
                                   LocalDate inicioCiclo, boolean temCpf, boolean pontoCelular,
                                   java.math.BigDecimal areaLatitude, java.math.BigDecimal areaLongitude,
                                   Integer areaRaioM, String areaNome) {
        public static ColaboradorVisao de(Colaborador c, Usuario u, boolean facial) {
            return new ColaboradorVisao(c.getId(), u.getId(), u.getNome(), u.getEmail(), u.getPerfil().name(),
                    c.getMatricula(), c.getCargo(), c.getDataAdmissao(), c.getDataDesligamento(),
                    c.getCargaDiariaMinutos(), c.getDiasTrabalho(), c.getEntradaPrevista(), u.isAtivo(), facial,
                    c.getGestorId(), c.getEscala(), c.getEscala().descricao(), c.getInicioCiclo(), c.temCpf(),
                    c.isPontoCelular(), c.getAreaLatitude(), c.getAreaLongitude(), c.getAreaRaioM(), c.getAreaNome());
        }
    }

    public record AusenciaVisao(UUID id, UUID colaboradorId, AusenciaRepository.Tipo tipo, LocalDate inicio,
                                LocalDate fim, Integer minutos, String motivo, AusenciaRepository.Status status,
                                Instant solicitadoEm, UUID decididoPor, Instant decididoEm, String motivoDecisao) {
        public static AusenciaVisao de(AusenciaRepository.Ausencia a) {
            return new AusenciaVisao(a.id(), a.colaboradorId(), a.tipo(), a.inicio(), a.fim(), a.minutos(), a.motivo(),
                    a.status(), a.solicitadoEm(), a.decididoPor(), a.decididoEm(), a.motivoDecisao());
        }
    }

    public record FechamentoVisao(UUID id, UUID colaboradorId, LocalDate competencia, int trabalhadoMin,
                                  int previstoMin, int extrasMin, int extras100Min, int saldoPeriodoMin,
                                  int saldoAnteriorMin, int saldoFinalMin, int faltas, int atrasos, Instant fechadoEm,
                                  FechamentoRepository.Situacao situacao, Instant respondidoEm, String contestacao) {
        public static FechamentoVisao de(FechamentoRepository.Fechamento f) {
            return f == null ? null : new FechamentoVisao(f.id(), f.colaboradorId(), f.competencia(), f.trabalhadoMin(),
                    f.previstoMin(), f.extrasMin(), f.extras100Min(), f.saldoPeriodoMin(), f.saldoAnteriorMin(),
                    f.saldoFinalMin(), f.faltas(), f.atrasos(), f.fechadoEm(), f.situacao(), f.respondidoEm(),
                    f.contestacao());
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

    /** Resposta de download: anexo, sem cache (comprovante tem CPF). */
    static org.springframework.http.ResponseEntity<byte[]> pdf(br.com.pontoeletronico.servico.ComprovanteService.Pdf pdf) {
        return arquivo(pdf.nome(), "application/pdf", pdf.conteudo(), pdf.assinado());
    }

    static org.springframework.http.ResponseEntity<byte[]> arquivo(String nome, String tipo, byte[] conteudo,
                                                                    boolean assinado) {
        return org.springframework.http.ResponseEntity.ok()
                .header("Content-Disposition", org.springframework.http.ContentDisposition.attachment()
                        .filename(nome).build().toString())
                .header("Cache-Control", "no-store")
                .header("X-Assinado", Boolean.toString(assinado))
                .header("Access-Control-Expose-Headers", "X-Assinado, Content-Disposition")
                .contentType(org.springframework.http.MediaType.parseMediaType(tipo))
                .body(conteudo);
    }
}
