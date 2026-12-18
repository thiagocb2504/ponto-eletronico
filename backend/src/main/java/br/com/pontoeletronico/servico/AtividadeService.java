package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.AtividadeRepository;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.jornada.Atividade;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Atividade agregada (fase 5). O navegador autorizado mede só se a pessoa está ativa ou ociosa no computador
 * (Idle Detection API) e manda trechos; aqui viram resumo, alertas acima de 25 min e média por colaborador.
 * O colaborador vê exatamente o mesmo que o RH e o gestor veem.
 */
@Service
public class AtividadeService {

    /** Tamanho máximo de um trecho: o navegador fecha um trecho a cada envio (poucos minutos). */
    static final Duration TRECHO_MAXIMO = Duration.ofHours(4);
    /** Aceita trechos com até 7 dias (computador que ficou sem rede) e no máximo 2 min no futuro (relógio). */
    static final Duration ATRASO_MAXIMO = Duration.ofDays(7);
    static final Duration ADIANTAMENTO_MAXIMO = Duration.ofMinutes(2);
    public static final int LOTE_MAXIMO = 200;

    public record NovoTrecho(UUID id, Instant inicio, Instant fim, Atividade.Estado estado) {
    }

    public record LinhaEquipe(UUID colaboradorId, String nome, String matricula, long ativoMin, long ociosoMin,
                              long mediaOciosaDiaMin, int diasMedidos, int alertas, int alertasPendentes) {
    }

    private final AtividadeRepository atividades;
    private final EquipeService equipe;
    private final UsuarioRepository usuarios;
    private final PontoService ponto;
    private final Clock relogio;

    public AtividadeService(AtividadeRepository atividades, EquipeService equipe, UsuarioRepository usuarios,
                            PontoService ponto, Clock relogio) {
        this.atividades = atividades;
        this.equipe = equipe;
        this.usuarios = usuarios;
        this.ponto = ponto;
        this.relogio = relogio;
    }

    /** RF15: grava os trechos medidos no navegador autorizado. Idempotente pelo id; devolve quantos eram novos. */
    @Transactional
    public int registrar(UsuarioAutenticado eu, List<NovoTrecho> trechos) {
        UUID colaborador = eu.exigirColaborador();
        eu.exigirDispositivo();
        Instant agora = relogio.instant();
        int novos = 0;
        for (NovoTrecho t : trechos) {
            if (!t.fim().isAfter(t.inicio()) || Duration.between(t.inicio(), t.fim()).compareTo(TRECHO_MAXIMO) > 0) {
                throw ErroApi.invalido("Trecho de atividade com duração inválida");
            }
            if (t.fim().isAfter(agora.plus(ADIANTAMENTO_MAXIMO)) || t.inicio().isBefore(agora.minus(ATRASO_MAXIMO))) {
                throw ErroApi.invalido("Trecho de atividade fora do período aceito");
            }
            if (atividades.inserir(eu.empresaId(), colaborador, t.id(), t.inicio(), t.fim(), t.estado())) {
                novos++;
            }
        }
        return novos;
    }

    @Transactional(readOnly = true)
    public Atividade.Resumo minha(UsuarioAutenticado eu, LocalDate de, LocalDate ate) {
        return resumo(eu.empresaId(), eu.exigirColaborador(), de, ate);
    }

    /** Mesma visão do colaborador, para quem acompanha a equipe (transparência: os dois veem o mesmo). */
    @Transactional(readOnly = true)
    public Atividade.Resumo doColaborador(UsuarioAutenticado eu, UUID colaboradorId, LocalDate de, LocalDate ate) {
        return resumo(eu.empresaId(), equipe.exigir(eu, colaboradorId).getId(), de, ate);
    }

    private Atividade.Resumo resumo(UUID empresaId, UUID colaboradorId, LocalDate de, LocalDate ate) {
        ZoneId zona = ponto.zonaDa(empresaId);
        PontoService.Intervalo intervalo = PontoService.Intervalo.de(de, ate, zona);
        List<Atividade.Trecho> trechos = atividades.entre(empresaId, List.of(colaboradorId), intervalo.inicio(),
                intervalo.fim()).stream().map(AtividadeRepository.Linha::trecho).toList();
        return Atividade.resumir(trechos, zona);
    }

    /** RF10: média de tempo ocioso e alertas por colaborador (RH: empresa; gestor: a própria equipe). */
    @Transactional(readOnly = true)
    public List<LinhaEquipe> equipe(UsuarioAutenticado eu, LocalDate de, LocalDate ate) {
        ZoneId zona = ponto.zonaDa(eu.empresaId());
        PontoService.Intervalo intervalo = PontoService.Intervalo.de(de, ate, zona);
        List<Colaborador> visiveis = equipe.colaboradores(eu).stream()
                .filter(c -> c.vigenteEntre(de, ate)).toList();
        Map<UUID, List<Atividade.Trecho>> porColaborador = atividades
                .entre(eu.empresaId(), visiveis.stream().map(Colaborador::getId).toList(), intervalo.inicio(), intervalo.fim())
                .stream().collect(Collectors.groupingBy(AtividadeRepository.Linha::colaboradorId,
                        Collectors.mapping(AtividadeRepository.Linha::trecho, Collectors.toList())));
        Map<UUID, Usuario> nomes = usuarios.findByEmpresaId(eu.empresaId()).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));
        return visiveis.stream().map(c -> {
            Atividade.Resumo r = Atividade.resumir(porColaborador.getOrDefault(c.getId(), List.of()), zona);
            Usuario u = nomes.get(c.getUsuarioId());
            return new LinhaEquipe(c.getId(), u == null ? c.getMatricula() : u.getNome(), c.getMatricula(),
                    r.ativoMin(), r.ociosoMin(), r.mediaOciosaDiaMin(), r.dias().size(), r.alertas(), r.alertasPendentes());
        }).sorted(Comparator.comparing(LinhaEquipe::nome)).toList();
    }

    /** RF05: o próprio colaborador explica uma ociosidade longa (reunião, chamada, pausa). */
    @Transactional
    public Atividade.Resumo justificar(UsuarioAutenticado eu, Instant inicio, Instant fim,
                                       Atividade.Justificativa justificativa, String texto, LocalDate de, LocalDate ate) {
        UUID colaborador = eu.exigirColaborador();
        if (!fim.isAfter(inicio)) {
            throw ErroApi.invalido("Período inválido");
        }
        if (justificativa == Atividade.Justificativa.OUTRO && (texto == null || texto.isBlank())) {
            throw ErroApi.invalido("Explique em poucas palavras o que foi");
        }
        int alterados = atividades.justificar(eu.empresaId(), colaborador, inicio, fim, justificativa,
                texto == null || texto.isBlank() ? null : texto.strip(), relogio.instant());
        if (alterados == 0) {
            throw ErroApi.naoEncontrado("Ociosidade");
        }
        return resumo(eu.empresaId(), colaborador, de, ate);
    }
}
