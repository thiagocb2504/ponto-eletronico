package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Dispositivo;
import br.com.pontoeletronico.dominio.DispositivoRepository;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.time.Clock;
import java.time.Instant;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DispositivoService {

    private final DispositivoRepository dispositivos;
    private final Clock relogio;

    public DispositivoService(DispositivoRepository dispositivos, Clock relogio) {
        this.dispositivos = dispositivos;
        this.relogio = relogio;
    }

    /** Heartbeat a cada 60 s enquanto a tela de ponto está aberta: alimenta o "online" do status em tempo real. */
    @Transactional
    public Instant heartbeat(UsuarioAutenticado eu) {
        Dispositivo dispositivo = dispositivos.findById(eu.exigirDispositivo())
                .filter(d -> d.getEmpresaId().equals(eu.empresaId()) && d.isAtivo())
                .orElseThrow(() -> ErroApi.proibido("Dispositivo inativo"));
        Instant agora = relogio.instant();
        dispositivo.registrarHeartbeat(agora);
        return agora;
    }
}
