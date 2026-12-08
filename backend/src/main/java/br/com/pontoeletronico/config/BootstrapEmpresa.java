package br.com.pontoeletronico.config;

import br.com.pontoeletronico.dominio.Empresa;
import br.com.pontoeletronico.dominio.EmpresaRepository;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.dominio.Usuario;
import br.com.pontoeletronico.dominio.UsuarioRepository;
import br.com.pontoeletronico.servico.Documentos;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cria a primeira empresa e a conta de RH a partir das variáveis PONTO_BOOTSTRAP_*.
 * Não faz nada se a empresa já existir. Depois da primeira subida, remova a senha do ambiente.
 */
@Component
public class BootstrapEmpresa implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(BootstrapEmpresa.class);

    private final PontoProperties propriedades;
    private final EmpresaRepository empresas;
    private final UsuarioRepository usuarios;
    private final PasswordEncoder codificador;

    public BootstrapEmpresa(PontoProperties propriedades, EmpresaRepository empresas, UsuarioRepository usuarios,
                            PasswordEncoder codificador) {
        this.propriedades = propriedades;
        this.empresas = empresas;
        this.usuarios = usuarios;
        this.codificador = codificador;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        PontoProperties.Bootstrap b = propriedades.bootstrap();
        if (b == null || !b.configurado()) {
            return;
        }
        String cnpj = b.empresaCnpj().replaceAll("\\D", "");
        if (empresas.findByCnpj(cnpj).isPresent()) {
            return;
        }
        if (!Documentos.cnpjValido(cnpj)) {
            throw new IllegalStateException("PONTO_BOOTSTRAP_EMPRESA_CNPJ inválido");
        }
        if (b.rhSenha().length() < 10) {
            throw new IllegalStateException("PONTO_BOOTSTRAP_RH_SENHA precisa ter ao menos 10 caracteres");
        }
        String fuso = b.fusoHorario() == null || b.fusoHorario().isBlank() ? "America/Sao_Paulo" : b.fusoHorario();
        Empresa empresa = empresas.save(new Empresa(b.empresaNome(), cnpj, fuso));
        usuarios.save(new Usuario(empresa.getId(), b.rhNome() == null ? "RH" : b.rhNome(), b.rhEmail(),
                codificador.encode(b.rhSenha()), Perfil.RH));
        log.info("Bootstrap: empresa {} e conta de RH criadas", empresa.getId());
    }
}
