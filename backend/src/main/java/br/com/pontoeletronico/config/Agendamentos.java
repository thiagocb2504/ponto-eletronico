package br.com.pontoeletronico.config;

import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.RepRepository;
import br.com.pontoeletronico.rep.RegistradorRep;
import br.com.pontoeletronico.seguranca.LimitadorTentativas;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Tarefas de fundo: limpeza do limitador de login e os eventos de disponibilidade do REP-P (AFD tipo 6, "07" ao
 * subir e "08" ao desligar) para as empresas que já usam o REP-P. Desligado nos testes (perfil "test").
 */
@Configuration
@EnableScheduling
@Profile("!test")
public class Agendamentos {

    private static final Logger log = LoggerFactory.getLogger(Agendamentos.class);

    private final LimitadorTentativas limitador;
    private final EmpresaRepository empresas;
    private final RepRepository rep;
    private final RegistradorRep registrador;

    public Agendamentos(LimitadorTentativas limitador, EmpresaRepository empresas, RepRepository rep,
                        RegistradorRep registrador) {
        this.limitador = limitador;
        this.empresas = empresas;
        this.rep = rep;
        this.registrador = registrador;
    }

    @Scheduled(fixedDelayString = "PT1H", initialDelayString = "PT5M")
    public void limparLimitador() {
        int n = limitador.limparVencidas();
        if (n > 0) {
            log.debug("Limitador: {} janelas vencidas removidas", n);
        }
        if (facial != null) {
            facial.limparImpressoes();
        }
    }

    private br.com.pontoeletronico.servico.FacialService facial;

    @org.springframework.beans.factory.annotation.Autowired
    void facial(br.com.pontoeletronico.servico.FacialService facial) {
        this.facial = facial;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void servicoDisponivel() {
        disponibilidade(true);
    }

    @PreDestroy
    public void servicoIndisponivel() {
        disponibilidade(false);
    }

    private void disponibilidade(boolean disponivel) {
        try {
            empresas.findAll().stream().filter(e -> rep.temEventoEmpresa(e.getId()))
                    .forEach(e -> registrador.registrarDisponibilidade(e.getId(), disponivel));
        } catch (RuntimeException e) {
            log.warn("Não foi possível registrar a {} do serviço no AFD: {}", disponivel ? "disponibilidade" : "indisponibilidade",
                    e.getMessage());
        }
    }
}
