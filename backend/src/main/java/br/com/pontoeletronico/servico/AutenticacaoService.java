package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.CredencialRepository;
import br.com.pontoeletronico.dominio.Dispositivo;
import br.com.pontoeletronico.dominio.DispositivoRepository;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.dominio.TipoCredencial;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.seguranca.EmissorToken;
import br.com.pontoeletronico.seguranca.HashToken;
import br.com.pontoeletronico.seguranca.LimitadorTentativas;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Login (RF01). Tudo roda no navegador; um navegador autorizado pelo RH guarda serial + token de dispositivo
 * e só ele recebe um JWT capaz de registrar ponto (ADR 0011).
 * <ul>
 *   <li>{@link #loginPainel}: e-mail e senha, em qualquer navegador; se vier um dispositivo válido do próprio
 *       colaborador, o token também registra ponto.</li>
 *   <li>{@link #loginDispositivo}: PIN do crachá, CPF ou RG, só em navegador autorizado.</li>
 * </ul>
 * O login facial (fase 4) vai reaproveitar {@link #loginDispositivo}: o navegador manda o embedding, nunca a imagem.
 */
@Service
public class AutenticacaoService {

    /** @param fusoHorario fuso da empresa: o painel mostra horários e agrupa dias nele. */
    /** @param dispositivoId presente quando a sessão pode registrar ponto (navegador autorizado). */
    /** @param pontoCelular o RH liberou o ponto pelo celular desta pessoa (ADR 0020): pode marcar fora do computador */
    public record Sessao(String token, Instant expiraEm, UUID usuarioId, UUID empresaId, Perfil perfil,
                         String nome, UUID colaboradorId, String fusoHorario, UUID dispositivoId,
                         boolean pontoCelular) {

        public Sessao(String token, Instant expiraEm, UUID usuarioId, UUID empresaId, Perfil perfil, String nome,
                      UUID colaboradorId, String fusoHorario, UUID dispositivoId) {
            this(token, expiraEm, usuarioId, empresaId, perfil, nome, colaboradorId, fusoHorario, dispositivoId, false);
        }
    }

    private final UsuarioRepository usuarios;
    private final EmpresaRepository empresas;
    private final ColaboradorRepository colaboradores;
    private final DispositivoRepository dispositivos;
    private final CredencialRepository credenciais;
    private final PasswordEncoder codificador;
    private final EmissorToken emissor;
    private final LimitadorTentativas limitador;
    private final Clock relogio;
    /** Usado quando o usuário não existe, para o tempo de resposta não revelar quais contas existem. */
    private final String hashFicticio;
    private final FacialService facial;
    private final double limiarFacial;
    private br.com.pontoeletronico.dominio.CodigoAcessoRepository codigos;
    private CadastroService cadastro;

    /** Injeção por setter: o construtor já é grande e o primeiro acesso é opcional no fluxo. */
    @org.springframework.beans.factory.annotation.Autowired
    void primeiroAcesso(br.com.pontoeletronico.dominio.CodigoAcessoRepository codigos, CadastroService cadastro) {
        this.codigos = codigos;
        this.cadastro = cadastro;
    }

    public AutenticacaoService(UsuarioRepository usuarios, EmpresaRepository empresas,
                               ColaboradorRepository colaboradores,
                               DispositivoRepository dispositivos, CredencialRepository credenciais,
                               PasswordEncoder codificador, EmissorToken emissor, LimitadorTentativas limitador,
                               Clock relogio, FacialService facial, br.com.pontoeletronico.config.PontoProperties propriedades) {
        this.facial = facial;
        this.limiarFacial = propriedades.biometria().limiar();
        this.usuarios = usuarios;
        this.empresas = empresas;
        this.colaboradores = colaboradores;
        this.dispositivos = dispositivos;
        this.credenciais = credenciais;
        this.codificador = codificador;
        this.emissor = emissor;
        this.limitador = limitador;
        this.relogio = relogio;
        this.hashFicticio = codificador.encode("valor-ficticio-para-tempo-constante");
    }

    @Transactional(readOnly = true)
    public Sessao loginPainel(String email, String senha) {
        return loginPainel(email, senha, null, null);
    }

    @Transactional(readOnly = true)
    public Sessao loginPainel(String email, String senha, String serial, String tokenDispositivo) {
        String chave = "email:" + email.trim().toLowerCase();
        limitador.verificar(chave);

        Optional<Usuario> encontrado = usuarios.buscarPorEmail(email.trim())
                .filter(Usuario::isAtivo)
                .filter(u -> u.getSenhaHash() != null);
        String hash = encontrado.map(Usuario::getSenhaHash).orElse(hashFicticio);
        boolean confere = codificador.matches(senha, hash) && encontrado.isPresent();
        if (!confere) {
            limitador.registrarFalha(chave);
            throw ErroApi.credenciaisInvalidas();
        }
        limitador.registrarSucesso(chave);

        Usuario usuario = encontrado.get();
        Optional<Colaborador> vinculo = colaboradores.findByUsuarioId(usuario.getId()).filter(c -> c.ativoEm(hoje()));
        UUID colaboradorId = vinculo.map(Colaborador::getId).orElse(null);
        boolean celular = vinculo.map(Colaborador::isPontoCelular).orElse(false);
        UUID dispositivoId = colaboradorId == null ? null
                : dispositivoValido(serial, tokenDispositivo)
                        .filter(d -> d.getColaboradorId().equals(colaboradorId))
                        .map(Dispositivo::getId)
                        .orElse(null);
        EmissorToken.TokenEmitido token = dispositivoId != null
                ? emissor.paraDispositivo(usuario, colaboradorId, dispositivoId)
                : emissor.paraPainel(usuario, colaboradorId);
        return new Sessao(token.token(), token.expiraEm(), usuario.getId(), usuario.getEmpresaId(),
                usuario.getPerfil(), usuario.getNome(), colaboradorId, fusoDa(usuario.getEmpresaId()), dispositivoId,
                celular);
    }

    /**
     * RF01 por rosto: verificação 1:1. O computador autorizado diz quem deveria estar ali; o vetor calculado no
     * navegador (nunca a imagem) é comparado só com o template dessa pessoa. A prova de vida acontece no navegador.
     */
    @Transactional
    public Sessao loginFacial(String serial, String tokenDispositivo, java.util.List<Double> descritor) {
        String chave = "dispositivo:" + serial;
        limitador.verificar(chave);
        Optional<Dispositivo> dispositivo = dispositivoValido(serial, tokenDispositivo);
        Optional<Colaborador> colaborador = dispositivo.flatMap(d -> colaboradores.findById(d.getColaboradorId()))
                .filter(c -> c.ativoEm(hoje()));
        Optional<Usuario> usuario = colaborador.flatMap(c -> usuarios.findById(c.getUsuarioId())).filter(Usuario::isAtivo);
        if (usuario.isEmpty()) {
            limitador.registrarFalha(chave);
            throw ErroApi.credenciaisInvalidas();
        }
        Colaborador c = colaborador.get();
        Optional<Double> distancia = facial.menorDistancia(c.getEmpresaId(), c.getId(), descritor);
        if (distancia.isEmpty()) {
            throw ErroApi.invalido("Rosto ainda não cadastrado. Entre com PIN, CPF ou RG e cadastre em \"Meu rosto\".");
        }
        if (distancia.get() > limiarFacial) {
            limitador.registrarFalha(chave);
            throw new ErroApi(org.springframework.http.HttpStatus.UNAUTHORIZED, "Rosto não reconhecido. Tente de novo ou use o PIN.");
        }
        if (!facial.registrarUso(c.getId(), descritor)) {
            // Vetor idêntico a um já aceito: reenvio de uma leitura capturada, não uma câmera ao vivo.
            limitador.registrarFalha(chave);
            throw new ErroApi(org.springframework.http.HttpStatus.UNAUTHORIZED, "Leitura repetida. Olhe para a câmera de novo ou use o PIN.");
        }
        limitador.registrarSucesso(chave);
        Usuario u = usuario.get();
        EmissorToken.TokenEmitido token = emissor.paraDispositivo(u, c.getId(), dispositivo.get().getId());
        return new Sessao(token.token(), token.expiraEm(), u.getId(), u.getEmpresaId(), u.getPerfil(), u.getNome(),
                c.getId(), fusoDa(u.getEmpresaId()), dispositivo.get().getId());
    }

    @Transactional(readOnly = true)
    public Sessao loginDispositivo(String serial, String tokenDispositivo, TipoCredencial tipo, String valor) {
        if (tipo == TipoCredencial.FACIAL) {
            throw ErroApi.invalido("Para entrar pelo rosto, use o login facial.");
        }
        String chave = "dispositivo:" + serial;
        limitador.verificar(chave);

        Optional<Dispositivo> dispositivo = dispositivoValido(serial, tokenDispositivo);
        String hash = dispositivo
                .flatMap(d -> credenciais.findByColaboradorIdAndTipoAndAtivoTrue(d.getColaboradorId(), tipo))
                .map(c -> c.getValorHash())
                .orElse(null);
        boolean confere = codificador.matches(tipo.normalizar(valor), hash != null ? hash : hashFicticio)
                && hash != null;

        Optional<Colaborador> colaborador = dispositivo.flatMap(d -> colaboradores.findById(d.getColaboradorId()))
                .filter(c -> c.ativoEm(hoje()));
        Optional<Usuario> usuario = colaborador.flatMap(c -> usuarios.findById(c.getUsuarioId()))
                .filter(Usuario::isAtivo);
        if (!confere || usuario.isEmpty()) {
            limitador.registrarFalha(chave);
            throw ErroApi.credenciaisInvalidas();
        }
        limitador.registrarSucesso(chave);

        Usuario u = usuario.get();
        UUID colaboradorId = colaborador.get().getId();
        if (tipo == TipoCredencial.CPF && !colaborador.get().temCpf() && cadastro != null) {
            cadastro.guardarCpfSeAusente(colaboradorId, tipo.normalizar(valor));
        }
        EmissorToken.TokenEmitido token = emissor.paraDispositivo(u, colaboradorId, dispositivo.get().getId());
        return new Sessao(token.token(), token.expiraEm(), u.getId(), u.getEmpresaId(), u.getPerfil(), u.getNome(),
                colaboradorId, fusoDa(u.getEmpresaId()), dispositivo.get().getId());
    }

    /**
     * Primeiro acesso no computador autorizado: com o código de uso único que o RH entregou, a pessoa cria o
     * próprio PIN e já entra. O computador precisa ser dela (o código sozinho não basta).
     */
    @Transactional
    public Sessao primeiroAcesso(String serial, String tokenDispositivo, String codigo, String novoPin) {
        String chave = "primeiro:" + serial;
        limitador.verificar(chave);
        Optional<Dispositivo> dispositivo = dispositivoValido(serial, tokenDispositivo);
        Optional<Colaborador> colaborador = dispositivo.flatMap(d -> colaboradores.findById(d.getColaboradorId()))
                .filter(c -> c.ativoEm(hoje()));
        Optional<Usuario> usuario = colaborador.flatMap(c -> usuarios.findById(c.getUsuarioId())).filter(Usuario::isAtivo);
        String digitos = codigo == null ? "" : codigo.replaceAll("\\D", "");
        Optional<br.com.pontoeletronico.dominio.CodigoAcessoRepository.Codigo> valido = colaborador.stream()
                .flatMap(c -> codigos.validos(c.getId(), relogio.instant()).stream())
                .filter(c -> codificador.matches(digitos, c.hash()))
                .findFirst();
        if (usuario.isEmpty() || valido.isEmpty()) {
            codificador.matches(digitos, hashFicticio); // tempo de resposta parecido com o de um código válido
            limitador.registrarFalha(chave);
            throw new ErroApi(org.springframework.http.HttpStatus.UNAUTHORIZED,
                    "Código inválido ou vencido. Peça um novo ao RH.");
        }
        Colaborador c = colaborador.get();
        cadastro.definirCredencial(c.getEmpresaId(), c.getId(), TipoCredencial.PIN, novoPin);
        codigos.usar(valido.get().id(), relogio.instant());
        limitador.registrarSucesso(chave);
        Usuario u = usuario.get();
        EmissorToken.TokenEmitido token = emissor.paraDispositivo(u, c.getId(), dispositivo.get().getId());
        return new Sessao(token.token(), token.expiraEm(), u.getId(), u.getEmpresaId(), u.getPerfil(), u.getNome(),
                c.getId(), fusoDa(u.getEmpresaId()), dispositivo.get().getId());
    }

    private Optional<Dispositivo> dispositivoValido(String serial, String tokenDispositivo) {
        if (serial == null || serial.isBlank() || tokenDispositivo == null || tokenDispositivo.isBlank()) {
            return Optional.empty();
        }
        return dispositivos.findBySerial(serial)
                .filter(Dispositivo::isAtivo)
                .filter(d -> HashToken.confere(tokenDispositivo, d.getTokenHash()));
    }

    private String fusoDa(UUID empresaId) {
        return empresas.findById(empresaId).map(e -> e.getZona().getId()).orElse("America/Sao_Paulo");
    }

    private LocalDate hoje() {
        return LocalDate.now(relogio);
    }
}
