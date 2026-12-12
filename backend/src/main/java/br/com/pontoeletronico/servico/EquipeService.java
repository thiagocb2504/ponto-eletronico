package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.Colaborador;
import br.com.pontoeletronico.dominio.ColaboradorRepository;
import br.com.pontoeletronico.dominio.Perfil;
import br.com.pontoeletronico.seguranca.UsuarioAutenticado;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Quem cada um pode acompanhar (ADR 0016): RH, todos da empresa; GESTOR, só a própria equipe (colaboradores com
 * gestor_id = colaborador do gestor). Sempre dentro da empresa do token.
 */
@Service
public class EquipeService {

    private final ColaboradorRepository colaboradores;

    public EquipeService(ColaboradorRepository colaboradores) {
        this.colaboradores = colaboradores;
    }

    public List<Colaborador> colaboradores(UsuarioAutenticado eu) {
        return switch (eu.perfil()) {
            case RH -> colaboradores.findByEmpresaIdOrderByMatricula(eu.empresaId());
            case GESTOR -> colaboradores.findByEmpresaIdAndGestorIdOrderByMatricula(eu.empresaId(), eu.exigirColaborador());
            case COLABORADOR -> throw ErroApi.proibido("Sem acesso à equipe");
        };
    }

    /** null = todos da empresa (RH); senão, os ids da equipe do gestor. */
    public Set<UUID> idsVisiveis(UsuarioAutenticado eu) {
        if (eu.perfil() == Perfil.RH) {
            return null;
        }
        return colaboradores(eu).stream().map(Colaborador::getId).collect(Collectors.toSet());
    }

    /** O colaborador, se quem chama pode acompanhá-lo; 404 caso contrário (não revela se existe). */
    public Colaborador exigir(UsuarioAutenticado eu, UUID colaboradorId) {
        Colaborador c = colaboradores.findByIdAndEmpresaId(colaboradorId, eu.empresaId())
                .orElseThrow(() -> ErroApi.naoEncontrado("Colaborador"));
        boolean pode = switch (eu.perfil()) {
            case RH -> true;
            case GESTOR -> eu.colaboradorId() != null && eu.colaboradorId().equals(c.getGestorId());
            case COLABORADOR -> false;
        };
        if (!pode) {
            throw ErroApi.naoEncontrado("Colaborador");
        }
        return c;
    }
}
