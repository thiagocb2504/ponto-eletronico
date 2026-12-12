package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Dispositivo;
import br.com.pontoeletronico.dominio.DispositivoRepository;
import br.com.pontoeletronico.dominio.RegistroPonto;
import br.com.pontoeletronico.dominio.RegistroPontoRepository;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Status em tempo real de todos os colaboradores da empresa (RF07). */
@Service
public class StatusService {

    /** O navegador autorizado envia heartbeat a cada 60 s com a tela de ponto aberta; 3 min sem sinal = offline. */
    static final Duration LIMITE_ONLINE = Duration.ofMinutes(3);

    public enum Estado { SEM_REGISTRO_HOJE, TRABALHANDO, EM_ALMOCO, ENCERRADO }

    public record StatusColaborador(UUID colaboradorId, String nome, String matricula, Estado estado,
                                    Instant ultimaMarcacao, boolean online, Instant ultimoHeartbeat) {
    }

    private final ColaboradorRepository colaboradores;
    private final UsuarioRepository usuarios;
    private final RegistroPontoRepository registros;
    private final DispositivoRepository dispositivos;
    private final PontoService ponto;
    private final Clock relogio;

    public StatusService(ColaboradorRepository colaboradores, UsuarioRepository usuarios,
                         RegistroPontoRepository registros, DispositivoRepository dispositivos, PontoService ponto,
                         Clock relogio) {
        this.colaboradores = colaboradores;
        this.usuarios = usuarios;
        this.registros = registros;
        this.dispositivos = dispositivos;
        this.ponto = ponto;
        this.relogio = relogio;
    }

    @Transactional(readOnly = true)
    public List<StatusColaborador> status(UUID empresaId) {
        return status(empresaId, null);
    }

    /** @param visiveis null = todos da empresa; senão, só esses (equipe do gestor). */
    @Transactional(readOnly = true)
    public List<StatusColaborador> status(UUID empresaId, java.util.Set<UUID> visiveis) {
        ZoneId zona = ponto.zonaDa(empresaId);
        Instant agora = relogio.instant();
        LocalDate hoje = LocalDate.ofInstant(agora, zona);
        Instant inicioDoDia = hoje.atStartOfDay(zona).toInstant();

        Map<UUID, RegistroPonto> ultimas = registros.ultimasPorColaborador(empresaId, inicioDoDia).stream()
                .collect(Collectors.toMap(RegistroPonto::getColaboradorId, Function.identity()));
        Map<UUID, Instant> heartbeats = dispositivos.findByEmpresaId(empresaId).stream()
                .filter(Dispositivo::isAtivo)
                .filter(d -> d.getUltimoHeartbeat() != null)
                .collect(Collectors.toMap(Dispositivo::getColaboradorId, Dispositivo::getUltimoHeartbeat,
                        (a, b) -> a.isAfter(b) ? a : b));
        Map<UUID, Usuario> usuariosPorId = usuarios.findByEmpresaId(empresaId).stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));

        return colaboradores.findByEmpresaIdOrderByMatricula(empresaId).stream()
                .filter(c -> c.ativoEm(hoje))
                .filter(c -> visiveis == null || visiveis.contains(c.getId()))
                .map(c -> montar(c, usuariosPorId.get(c.getUsuarioId()), ultimas.get(c.getId()),
                        heartbeats.get(c.getId()), agora))
                .filter(Objects::nonNull)
                .sorted(Comparator.comparing(StatusColaborador::nome))
                .toList();
    }

    private StatusColaborador montar(Colaborador c, Usuario u, RegistroPonto ultima, Instant heartbeat, Instant agora) {
        if (u == null) {
            return null;
        }
        Estado estado = ultima == null ? Estado.SEM_REGISTRO_HOJE : switch (ultima.getTipo()) {
            case ENTRADA, ALMOCO_FIM -> Estado.TRABALHANDO;
            case ALMOCO_INICIO -> Estado.EM_ALMOCO;
            case SAIDA -> Estado.ENCERRADO;
        };
        boolean online = heartbeat != null && Duration.between(heartbeat, agora).compareTo(LIMITE_ONLINE) <= 0;
        return new StatusColaborador(c.getId(), u.getNome(), c.getMatricula(), estado,
                ultima == null ? null : ultima.getMomento(), online, heartbeat);
    }
}
