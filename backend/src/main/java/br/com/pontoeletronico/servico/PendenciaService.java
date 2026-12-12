package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.JornadaDia;
import br.com.pontoeletronico.jornada.Ocorrencia;
import br.com.pontoeletronico.jornada.ResumoPeriodo;
import br.com.pontoeletronico.jornada.TipoDia;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lembretes para o RH e o gestor: quem não bateu a entrada hoje e quem tem dia incompleto (ex.: esqueceu a saída)
 * nos últimos 7 dias. Só sugere: nunca bloqueia marcação.
 */
@Service
public class PendenciaService {

    /** Sem entrada prevista cadastrada, considera esta hora (mais a tolerância) para avisar. */
    static final LocalTime ENTRADA_PADRAO = LocalTime.of(9, 0);
    static final int TOLERANCIA_MIN = 15;
    static final int DIAS = 7;

    /** FORA_DA_AREA: marcação pelo celular fora da área permitida ou sem localização (ADR 0020). */
    public enum Tipo { SEM_ENTRADA_HOJE, DIA_INCOMPLETO, FALTA, FORA_DA_AREA }

    /** @param detalhe texto livre (ex.: distância até a área) */
    public record Pendencia(UUID colaboradorId, String nome, Tipo tipo, LocalDate data, List<Ocorrencia> ocorrencias,
                            String detalhe) {

        public Pendencia(UUID colaboradorId, String nome, Tipo tipo, LocalDate data, List<Ocorrencia> ocorrencias) {
            this(colaboradorId, nome, tipo, data, ocorrencias, null);
        }
    }

    private final EquipeService equipe;
    private final JornadaService jornada;
    private final UsuarioRepository usuarios;
    private final PontoService ponto;
    private final Clock relogio;

    private br.com.pontoeletronico.dominio.LocalizacaoRepository localizacoes;

    @org.springframework.beans.factory.annotation.Autowired
    void celular(br.com.pontoeletronico.dominio.LocalizacaoRepository localizacoes) {
        this.localizacoes = localizacoes;
    }

    public PendenciaService(EquipeService equipe, JornadaService jornada, UsuarioRepository usuarios,
                            PontoService ponto, Clock relogio) {
        this.equipe = equipe;
        this.jornada = jornada;
        this.usuarios = usuarios;
        this.ponto = ponto;
        this.relogio = relogio;
    }

    @Transactional(readOnly = true)
    public List<Pendencia> pendencias(UsuarioAutenticado eu) {
        ZoneId zona = ponto.zonaDa(eu.empresaId());
        LocalDate hoje = LocalDate.ofInstant(relogio.instant(), zona);
        LocalTime agora = LocalTime.ofInstant(relogio.instant(), zona);
        Map<UUID, String> nomes = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Usuario::getNome));
        List<Pendencia> lista = new ArrayList<>();
        Map<UUID, String> visiveis = new java.util.HashMap<>();
        for (Colaborador c : equipe.colaboradores(eu)) {
            if (!c.vigenteEntre(hoje, hoje) || c.getId().equals(eu.colaboradorId())) {
                continue;
            }
            String nome = nomes.getOrDefault(c.getUsuarioId(), "?");
            visiveis.put(c.getId(), nome);
            ResumoPeriodo r = jornada.resumo(eu.empresaId(), c.getId(), maxData(hoje.minusDays(DIAS), c.getDataAdmissao()), hoje);
            lista.addAll(doResumo(c.getId(), nome, r, hoje, agora,
                    c.getEntradaPrevista() != null ? c.getEntradaPrevista() : c.getEscala().entradaPadrao()));
        }
        if (localizacoes != null) {
            for (var f : localizacoes.foraDaArea(eu.empresaId(), hoje.minusDays(DIAS).atStartOfDay(zona).toInstant(),
                    hoje.plusDays(1).atStartOfDay(zona).toInstant())) {
                String nome = visiveis.get(f.colaboradorId());
                if (nome != null) {
                    String detalhe = f.distanciaM() < 0 ? "sem localização"
                            : f.distanciaM() >= 1000 ? String.format("%.1f km da área", f.distanciaM() / 1000.0).replace('.', ',')
                            : f.distanciaM() + " m da área";
                    lista.add(new Pendencia(f.colaboradorId(), nome, Tipo.FORA_DA_AREA,
                            LocalDate.ofInstant(f.momento(), zona), List.of(), detalhe));
                }
            }
        }
        lista.sort(Comparator.comparing(Pendencia::data).reversed().thenComparing(Pendencia::nome));
        return lista;
    }

    /** Regra pura dos lembretes a partir do espelho (testada em PendenciaServiceTest). */
    static List<Pendencia> doResumo(UUID id, String nome, ResumoPeriodo r, LocalDate hoje, LocalTime agora,
                                    LocalTime entradaPrevista) {
        List<Pendencia> lista = new ArrayList<>();
        for (JornadaDia d : r.dias()) {
            if (d.data().equals(hoje)) {
                LocalTime limite = (entradaPrevista != null ? entradaPrevista : ENTRADA_PADRAO).plusMinutes(TOLERANCIA_MIN);
                if (d.tipoDia() == TipoDia.TRABALHO && d.primeiraEntrada() == null && agora.isAfter(limite)) {
                    lista.add(new Pendencia(id, nome, Tipo.SEM_ENTRADA_HOJE, d.data(), List.of()));
                }
            } else if (d.temInconsistencia()) {
                lista.add(new Pendencia(id, nome, Tipo.DIA_INCOMPLETO, d.data(),
                        d.ocorrencias().stream().filter(Ocorrencia::inconsistencia).toList()));
            } else if (d.falta()) {
                lista.add(new Pendencia(id, nome, Tipo.FALTA, d.data(), List.of(Ocorrencia.FALTA)));
            }
        }
        return lista;
    }

    private static LocalDate maxData(LocalDate a, LocalDate b) {
        return a.isAfter(b) ? a : b;
    }
}
