package br.com.pontoeletronico.rep;

import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.ComprovanteRepository;
import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.OrigemRegistro;
import br.com.pontoeletronico.dominio.RepRepository;
import br.com.pontoeletronico.seguranca.CofreDados;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Grava, na mesma transação da marcação, o que o REP-P exige (Portaria MTP 671/2021): NSR, comprovante e o registro
 * tipo 7 com hash SHA-256 encadeado. Também registra os eventos de empresa (tipo 2), empregado (tipo 5) e
 * disponibilidade do serviço (tipo 6). Ajustes do RH não são marcações do REP: não consomem NSR (ADR 0019).
 */
@Component
public class RegistradorRep {

    /** Coletor "02": navegador (o celular também marca pelo navegador). */
    public static final int COLETOR_NAVEGADOR = 2;
    /** Sem a informação do navegador, chegou mais de 2 min depois de marcada = veio da fila off-line. */
    static final Duration LIMITE_ONLINE = Duration.ofMinutes(2);

    private final RepRepository rep;
    private final ComprovanteRepository comprovantes;
    private final ColaboradorRepository colaboradores;
    private final EmpresaRepository empresas;
    private final CofreDados cofre;

    public RegistradorRep(RepRepository rep, ComprovanteRepository comprovantes, ColaboradorRepository colaboradores,
                          EmpresaRepository empresas, CofreDados cofre) {
        this.rep = rep;
        this.comprovantes = comprovantes;
        this.colaboradores = colaboradores;
        this.empresas = empresas;
        this.cofre = cofre;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long marcar(UUID registroId, UUID empresaId, UUID colaboradorId, Instant momento, Instant recebidoEm,
                       OrigemRegistro origem, Boolean offline) {
        if (origem == OrigemRegistro.RH) {
            throw new IllegalArgumentException("ajuste do RH não é marcação do REP-P");
        }
        Empresa empresa = empresas.findById(empresaId).orElseThrow();
        if (!rep.temEventoEmpresa(empresaId)) {
            registrarEmpresa(empresa, null);
        }
        long nsr = rep.proximoNsr(empresaId);
        comprovantes.emitir(registroId, empresaId, nsr);
        boolean foraDeLinha = offline != null ? offline
                : Duration.between(momento, recebidoEm).compareTo(LIMITE_ONLINE) > 0;
        gravarTipo7(registroId, empresaId, colaboradorId, nsr, momento, recebidoEm, foraDeLinha, empresa.getZona());
        return nsr;
    }

    private void gravarTipo7(UUID registroId, UUID empresaId, UUID colaboradorId, long nsr, Instant momento,
                             Instant gravadoEm, boolean offline, ZoneId zona) {
        String cpf = colaboradores.findById(colaboradorId)
                .map(c -> cofre.decifrarCpf(c.getId(), c.getCpfCifrado())).orElse(null);
        String anterior = rep.hashAntesDe(empresaId, nsr).orElse(null);
        String hash = Afd.hashMarcacao(nsr, momento, cpf, gravadoEm, COLETOR_NAVEGADOR, offline, anterior, zona);
        rep.inserirMarcacao(registroId, empresaId, nsr, COLETOR_NAVEGADOR, offline, gravadoEm, hash);
    }

    /** Marcações anteriores à fase 8 (já com NSR) ganham o registro tipo 7, na ordem do NSR. */
    @Transactional
    public int completarPendentes(UUID empresaId) {
        Empresa empresa = empresas.findById(empresaId).orElseThrow();
        int n = 0;
        for (RepRepository.Pendente p : rep.pendentes(empresaId)) {
            gravarTipo7(p.registroId(), empresaId, p.colaboradorId(), p.nsr(), p.momento(), p.recebidoEm(),
                    Duration.between(p.momento(), p.recebidoEm()).compareTo(LIMITE_ONLINE) > 0, empresa.getZona());
            n++;
        }
        return n;
    }

    /** Tipo 2: identificação do empregador (na primeira marcação e a cada alteração dos dados). */
    @Transactional
    public void registrarEmpresa(Empresa empresa, UUID responsavel) {
        long nsr = rep.proximoNsr(empresa.getId());
        rep.inserirEmpresa(empresa.getId(), nsr, responsavel, empresa.getNome(), empresa.getCnpj(),
                empresa.getCnoCaepf(), empresa.getLocalPrestacao());
    }

    /**
     * Tipo 5: inclusão quando o CPF passa a existir; alteração quando muda nome ou CPF; exclusão no desligamento.
     * Sem CPF não há o que registrar (o leiaute identifica o empregado pelo CPF).
     */
    @Transactional
    public void registrarEmpregado(Colaborador c, String nome, char operacaoPedida, UUID responsavel) {
        if (c.getCpfCifrado() == null) {
            return;
        }
        String ultima = rep.ultimaOperacaoEmpregado(c.getId()).orElse(null);
        char operacao = operacaoPedida;
        if (operacao != 'E' && (ultima == null || ultima.equals("E"))) {
            operacao = 'I';
        }
        if (operacao == 'E' && (ultima == null || ultima.equals("E"))) {
            return;
        }
        long nsr = rep.proximoNsr(c.getEmpresaId());
        rep.inserirEmpregado(c.getEmpresaId(), nsr, responsavel, operacao, c.getId(), nome);
    }

    /** Tipo 6: "07" disponibilidade e "08" indisponibilidade do serviço. */
    @Transactional
    public void registrarDisponibilidade(UUID empresaId, boolean disponivel) {
        long nsr = rep.proximoNsr(empresaId);
        rep.inserirEventoSensivel(empresaId, nsr, disponivel ? "07" : "08");
    }

    /** CPF de um usuário (RH ou gestor) quando ele também é colaborador com CPF guardado. */
    public String cpfDoUsuario(UUID usuarioId) {
        if (usuarioId == null) {
            return null;
        }
        return rep.colaboradorDoUsuario(usuarioId).flatMap(colaboradores::findById)
                .map(c -> cofre.decifrarCpf(c.getId(), c.getCpfCifrado())).orElse(null);
    }
}
