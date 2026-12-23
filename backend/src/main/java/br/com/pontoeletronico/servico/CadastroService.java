package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Credencial;
import br.com.pontoeletronico.dominio.CredencialRepository;
import br.com.pontoeletronico.dominio.Dispositivo;
import br.com.pontoeletronico.dominio.DispositivoRepository;
import br.com.pontoeletronico.dominio.JornadaPadrao;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.dominio.SistemaOperacional;
import br.com.pontoeletronico.dominio.TipoCredencial;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.seguranca.HashToken;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Cadastro de colaboradores, credenciais e equipamentos pelo RH (RF08). */
@Service
public class CadastroService {

    /**
     * @param cpf         opcional no cadastro, mas exigido pela Portaria 671 no comprovante e no AFD: guardado como
     *                    hash (login) e cifrado (documentos)
     * @param escala      null: 8 h 5x2
     * @param inicioCiclo primeiro dia de trabalho, só na 12x36
     */
    public record NovoColaborador(String nome, String email, String senha, Perfil perfil, String matricula,
                                  String cargo, LocalDate dataAdmissao, LocalTime entradaPrevista, String cpf,
                                  br.com.pontoeletronico.jornada.Escala escala, LocalDate inicioCiclo) {

        public NovoColaborador(String nome, String email, String senha, Perfil perfil, String matricula,
                               String cargo, LocalDate dataAdmissao, LocalTime entradaPrevista) {
            this(nome, email, senha, perfil, matricula, cargo, dataAdmissao, entradaPrevista, null, null, null);
        }
    }

    public record ColaboradorCriado(Usuario usuario, Colaborador colaborador) {
    }

    /** O token em claro só existe nesta resposta: o RH o usa para autorizar o navegador e ele não é mostrado de novo. */
    public record DispositivoRegistrado(Dispositivo dispositivo, String tokenDispositivo) {
    }

    private final UsuarioRepository usuarios;
    private final ColaboradorRepository colaboradores;
    private final CredencialRepository credenciais;
    private final DispositivoRepository dispositivos;
    private final PasswordEncoder codificador;
    private final br.com.pontoeletronico.dominio.CodigoAcessoRepository codigos;
    private final java.time.Clock relogio;
    private br.com.pontoeletronico.seguranca.CofreDados cofreDados;
    private br.com.pontoeletronico.rep.RegistradorRep rep;

    @org.springframework.beans.factory.annotation.Autowired
    void fase8(br.com.pontoeletronico.seguranca.CofreDados cofreDados, br.com.pontoeletronico.rep.RegistradorRep rep) {
        this.cofreDados = cofreDados;
        this.rep = rep;
    }

    /** Validade do código de primeiro acesso. */
    static final java.time.Duration VALIDADE_CODIGO = java.time.Duration.ofHours(48);
    private static final java.security.SecureRandom ALEATORIO = new java.security.SecureRandom();

    public record CodigoGerado(String codigo, java.time.Instant expiraEm) {
    }

    public CadastroService(UsuarioRepository usuarios, ColaboradorRepository colaboradores,
                           CredencialRepository credenciais, DispositivoRepository dispositivos,
                           PasswordEncoder codificador, br.com.pontoeletronico.dominio.CodigoAcessoRepository codigos,
                           java.time.Clock relogio) {
        this.codigos = codigos;
        this.relogio = relogio;
        this.usuarios = usuarios;
        this.colaboradores = colaboradores;
        this.credenciais = credenciais;
        this.dispositivos = dispositivos;
        this.codificador = codificador;
    }

    @Transactional
    public ColaboradorCriado criarColaborador(UUID empresaId, NovoColaborador dados) {
        if (usuarios.existsByEmailIgnoreCase(dados.email().trim())) {
            throw ErroApi.conflito("Já existe uma conta com este e-mail");
        }
        if (colaboradores.existsByEmpresaIdAndMatricula(empresaId, dados.matricula())) {
            throw ErroApi.conflito("Já existe um colaborador com esta matrícula");
        }
        if (dados.senha() != null && !dados.senha().isBlank() && dados.senha().length() < 10) {
            throw ErroApi.invalido("A senha precisa ter ao menos 10 caracteres");
        }
        String hash = dados.senha() == null || dados.senha().isBlank() ? null : codificador.encode(dados.senha());
        Perfil perfil = dados.perfil() == null ? Perfil.COLABORADOR : dados.perfil();
        Usuario usuario = usuarios.save(new Usuario(empresaId, dados.nome(), dados.email(), hash, perfil));
        String cpf = dados.cpf() == null || dados.cpf().isBlank() ? null
                : validarCredencial(TipoCredencial.CPF, dados.cpf());
        Colaborador colaborador = colaboradores.save(new Colaborador(empresaId, usuario.getId(), dados.matricula(),
                dados.cargo(), dados.dataAdmissao(),
                JornadaPadrao.CARGA_DIARIA_MINUTOS, JornadaPadrao.DIAS_TRABALHO, dados.entradaPrevista()));
        if (dados.escala() != null) {
            try {
                colaborador.definirEscala(dados.escala(), dados.entradaPrevista(), dados.inicioCiclo());
            } catch (IllegalArgumentException e) {
                throw ErroApi.invalido("Na escala 12x36, informe o primeiro dia de trabalho do ciclo");
            }
        }
        if (cpf != null) {
            colaboradores.flush();
            definirCredencial(empresaId, colaborador.getId(), TipoCredencial.CPF, cpf);
        }
        return new ColaboradorCriado(usuario, colaborador);
    }

    /** Define (ou troca) o PIN, CPF ou RG de login no navegador autorizado. O valor antigo é desativado. */
    @Transactional
    public void definirCredencial(UUID empresaId, UUID colaboradorId, TipoCredencial tipo, String valor) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        String normalizado = validarCredencial(tipo, valor);
        credenciais.findByColaboradorIdAndTipoAndAtivoTrue(colaborador.getId(), tipo).ifPresent(antiga -> {
            antiga.desativar();
            credenciais.saveAndFlush(antiga); // libera o índice único parcial antes da nova inserção
        });
        credenciais.save(Credencial.comHash(empresaId, colaborador.getId(), tipo, codificador.encode(normalizado)));
        if (tipo == TipoCredencial.CPF) {
            guardarCpf(colaborador, normalizado);
        }
    }

    /** CPF cifrado para comprovante, AFD e AEJ (ADR 0019) e registro tipo 5 (inclusão/alteração) no AFD. */
    private void guardarCpf(Colaborador colaborador, String cpf) {
        if (cpf.equals(cofreDados.decifrarCpf(colaborador.getId(), colaborador.getCpfCifrado()))) {
            return;
        }
        colaborador.guardarCpf(cofreDados.cifrarCpf(colaborador.getId(), cpf));
        String nome = usuarios.findById(colaborador.getUsuarioId()).map(Usuario::getNome).orElse(colaborador.getMatricula());
        rep.registrarEmpregado(colaborador, nome, 'A', null);
    }

    /** Quem entrou pelo CPF antes da fase 8 passa a ter a cópia cifrada sem o RH redigitar. */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void guardarCpfSeAusente(UUID colaboradorId, String cpf) {
        colaboradores.findById(colaboradorId).filter(c -> !c.temCpf()).ifPresent(c -> guardarCpf(c, cpf));
    }

    @Transactional
    public DispositivoRegistrado registrarDispositivo(UUID empresaId, UUID colaboradorId, SistemaOperacional sistema,
                                                      String serial) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        if (dispositivos.existsBySerial(serial)) {
            throw ErroApi.conflito("Já existe um dispositivo com este serial");
        }
        String token = HashToken.novoToken();
        Dispositivo dispositivo = dispositivos.save(
                new Dispositivo(empresaId, colaborador.getId(), sistema, serial, HashToken.sha256(token)));
        return new DispositivoRegistrado(dispositivo, token);
    }

    /**
     * Desligamento: encerra o acesso na hora, inclusive as sessões abertas (FiltroAcessoAtivo), desativa credenciais e
     * equipamentos e <b>elimina</b> o template facial (LGPD). Os registros de ponto ficam: são obrigação legal.
     */
    @Transactional
    public void desligar(UUID empresaId, UUID colaboradorId, LocalDate data) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        colaborador.desligar(data);
        usuarios.findById(colaborador.getUsuarioId()).ifPresent(u -> u.desativar(relogio.instant()));
        credenciais.eliminarTemplatesFaciais(colaborador.getId());
        rep.registrarEmpregado(colaborador, usuarios.findById(colaborador.getUsuarioId()).map(Usuario::getNome)
                .orElse(colaborador.getMatricula()), 'E', null);
        credenciais.findByColaboradorIdAndAtivoTrue(colaborador.getId()).forEach(Credencial::desativar);
        dispositivos.findByColaboradorIdAndAtivoTrue(colaborador.getId()).forEach(Dispositivo::desativar);
    }

    /**
     * Código de primeiro acesso (8 dígitos, uso único, 48 h): o RH entrega à pessoa, que cria o próprio PIN no
     * computador autorizado. Só o hash fica guardado; o código em claro aparece uma vez, nesta resposta.
     */
    @Transactional
    public CodigoGerado gerarCodigoAcesso(UUID empresaId, UUID colaboradorId, UUID rhUsuarioId) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        if (!colaborador.ativoEm(java.time.LocalDate.now(relogio))) {
            throw ErroApi.conflito("Colaborador desligado");
        }
        String codigo = String.format("%08d", ALEATORIO.nextInt(100_000_000));
        java.time.Instant agora = relogio.instant();
        java.time.Instant expira = agora.plus(VALIDADE_CODIGO);
        codigos.substituir(empresaId, colaborador.getId(), codificador.encode(codigo), rhUsuarioId, agora, expira);
        return new CodigoGerado(codigo, expira);
    }

    /** O próprio colaborador troca o PIN. Se já tem um, confirma o atual (a sessão pode ter sido aberta por outro). */
    @Transactional
    public void trocarMeuPin(UUID empresaId, UUID colaboradorId, String pinAtual, String novoPin) {
        credenciais.findByColaboradorIdAndTipoAndAtivoTrue(colaboradorId, TipoCredencial.PIN).ifPresent(atual -> {
            if (pinAtual == null || !codificador.matches(TipoCredencial.PIN.normalizar(pinAtual), atual.getValorHash())) {
                throw ErroApi.proibido("PIN atual não confere");
            }
        });
        definirCredencial(empresaId, colaboradorId, TipoCredencial.PIN, novoPin);
    }

    public boolean temPin(UUID colaboradorId) {
        return credenciais.findByColaboradorIdAndTipoAndAtivoTrue(colaboradorId, TipoCredencial.PIN).isPresent();
    }

    /** RH muda o perfil (ex.: promove a gestor). Ninguém muda o próprio perfil, para não se trancar fora. */
    @Transactional
    public void definirPerfil(UUID empresaId, UUID colaboradorId, Perfil perfil, UUID rhUsuarioId) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        Usuario usuario = usuarios.findByIdAndEmpresaId(colaborador.getUsuarioId(), empresaId)
                .orElseThrow(() -> ErroApi.naoEncontrado("Usuário"));
        if (usuario.getId().equals(rhUsuarioId)) {
            throw ErroApi.proibido("Você não pode mudar o próprio perfil");
        }
        if (usuario.getPerfil() == Perfil.GESTOR && perfil != Perfil.GESTOR
                && !colaboradores.findByEmpresaIdAndGestorIdOrderByMatricula(empresaId, colaboradorId).isEmpty()) {
            throw ErroApi.conflito("Esta pessoa ainda gerencia uma equipe: mude o gestor dela antes");
        }
        usuario.alterarPerfil(perfil);
    }

    /** Define quem aprova os pedidos do colaborador. O gestor precisa ter o perfil GESTOR; sem ciclos. */
    @Transactional
    public void definirGestor(UUID empresaId, UUID colaboradorId, UUID gestorId) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        if (gestorId != null) {
            Colaborador gestor = buscarColaborador(empresaId, gestorId);
            Usuario u = usuarios.findByIdAndEmpresaId(gestor.getUsuarioId(), empresaId)
                    .orElseThrow(() -> ErroApi.naoEncontrado("Usuário"));
            if (u.getPerfil() != Perfil.GESTOR) {
                throw ErroApi.invalido("Escolha uma pessoa com perfil de gestor");
            }
            if (gestorId.equals(colaboradorId)) {
                throw ErroApi.invalido("Ninguém é gestor de si mesmo");
            }
            for (UUID acima = gestor.getGestorId(); acima != null;
                 acima = colaboradores.findById(acima).map(Colaborador::getGestorId).orElse(null)) {
                if (acima.equals(colaboradorId)) {
                    throw ErroApi.invalido("Isso criaria um ciclo de gestores");
                }
            }
        }
        colaborador.definirGestor(gestorId);
    }

    public Colaborador buscarColaborador(UUID empresaId, UUID colaboradorId) {
        return colaboradores.findByIdAndEmpresaId(colaboradorId, empresaId)
                .orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
    }

    static String validarCredencial(TipoCredencial tipo, String valor) {
        if (tipo == TipoCredencial.FACIAL) {
            throw ErroApi.invalido("O cadastro facial é feito pelo navegador autorizado (fase 4)");
        }
        String normalizado = tipo.normalizar(valor);
        boolean valido = switch (tipo) {
            case PIN -> normalizado.matches("\\d{4,8}") && normalizado.chars().distinct().count() > 1;
            case CPF -> Documentos.cpfValido(normalizado);
            case RG -> normalizado.matches("[0-9A-Z]{5,14}");
            case FACIAL -> false;
        };
        if (!valido) {
            throw ErroApi.invalido(switch (tipo) {
                case PIN -> "O PIN precisa ter de 4 a 8 dígitos e não pode repetir um só dígito";
                case CPF -> "CPF inválido";
                default -> "RG inválido";
            });
        }
        return normalizado;
    }
}
