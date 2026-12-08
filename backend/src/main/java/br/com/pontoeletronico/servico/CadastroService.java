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

    public record NovoColaborador(String nome, String email, String senha, Perfil perfil, String matricula,
                                  String cargo, LocalDate dataAdmissao, LocalTime entradaPrevista) {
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

    public CadastroService(UsuarioRepository usuarios, ColaboradorRepository colaboradores,
                           CredencialRepository credenciais, DispositivoRepository dispositivos,
                           PasswordEncoder codificador) {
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
        Colaborador colaborador = colaboradores.save(new Colaborador(empresaId, usuario.getId(), dados.matricula(),
                dados.cargo(), dados.dataAdmissao(),
                JornadaPadrao.CARGA_DIARIA_MINUTOS, JornadaPadrao.DIAS_TRABALHO, dados.entradaPrevista()));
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
     * Desligamento: bloqueia o acesso, desativa credenciais e equipamentos e <b>elimina</b> o template
     * facial (LGPD). Os registros de ponto ficam: são obrigação legal.
     */
    @Transactional
    public void desligar(UUID empresaId, UUID colaboradorId, LocalDate data) {
        Colaborador colaborador = buscarColaborador(empresaId, colaboradorId);
        colaborador.desligar(data);
        usuarios.findById(colaborador.getUsuarioId()).ifPresent(Usuario::desativar);
        credenciais.eliminarTemplatesFaciais(colaborador.getId());
        credenciais.findByColaboradorIdAndAtivoTrue(colaborador.getId()).forEach(Credencial::desativar);
        dispositivos.findByColaboradorIdAndAtivoTrue(colaborador.getId()).forEach(Dispositivo::desativar);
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
