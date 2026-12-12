package br.com.pontoeletronico.servico;

import br.com.pontoeletronico.api.ErroApi;
import br.com.pontoeletronico.dominio.AusenciaRepository;
import br.com.pontoeletronico.dominio.AusenciaRepository.Ausencia;
import br.com.pontoeletronico.dominio.FeriadoRepository;
import br.com.pontoeletronico.dominio.FeriadoRepository.Abrangencia;
import br.com.pontoeletronico.jornada.Calendario;
import br.com.pontoeletronico.jornada.DiaEspecial;
import br.com.pontoeletronico.jornada.FeriadosNacionais;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Calendário da empresa: feriados nacionais (calculados) + estaduais, municipais e da empresa (cadastrados). */
@Service
public class CalendarioService {

    /** NACIONAL vem do código e não pode ser removido; os demais são do cadastro. */
    public record FeriadoVisao(UUID id, LocalDate data, String nome, String abrangencia, boolean removivel) {
    }

    public record Ano(int ano, List<FeriadoVisao> feriados, List<FeriadoVisao> sugestoes) {
    }

    private final FeriadoRepository feriados;
    private final AusenciaRepository ausencias;

    public CalendarioService(FeriadoRepository feriados, AusenciaRepository ausencias) {
        this.feriados = feriados;
        this.ausencias = ausencias;
    }

    @Transactional(readOnly = true)
    public Ano ano(UUID empresaId, int ano) {
        if (ano < 2000 || ano > 2100) {
            throw ErroApi.invalido("Ano fora do intervalo aceito");
        }
        LocalDate de = LocalDate.of(ano, 1, 1);
        LocalDate ate = LocalDate.of(ano, 12, 31);
        Map<LocalDate, FeriadoVisao> porData = new java.util.TreeMap<>();
        FeriadosNacionais.doAno(ano).forEach((d, nome) -> porData.put(d, new FeriadoVisao(null, d, nome, "NACIONAL", false)));
        for (FeriadoRepository.Feriado f : feriados.entre(empresaId, de, ate)) {
            porData.putIfAbsent(f.data(), new FeriadoVisao(f.id(), f.data(), f.nome(), f.abrangencia().name(), true));
        }
        List<FeriadoVisao> sugestoes = new ArrayList<>();
        FeriadosNacionais.sugestoes(ano).forEach((d, nome) -> {
            if (!porData.containsKey(d)) {
                sugestoes.add(new FeriadoVisao(null, d, nome, "SUGESTAO", false));
            }
        });
        return new Ano(ano, List.copyOf(porData.values()), sugestoes);
    }

    @Transactional
    public FeriadoVisao adicionar(UUID empresaId, LocalDate data, String nome, Abrangencia abrangencia) {
        if (FeriadosNacionais.doAno(data.getYear()).containsKey(data)) {
            throw ErroApi.conflito("Esta data já é feriado nacional");
        }
        if (feriados.existe(empresaId, data)) {
            throw ErroApi.conflito("Já existe um feriado nesta data");
        }
        UUID id = feriados.inserir(empresaId, data, nome.trim(), abrangencia);
        return new FeriadoVisao(id, data, nome.trim(), abrangencia.name(), true);
    }

    @Transactional
    public void remover(UUID empresaId, UUID id) {
        if (!feriados.remover(empresaId, id)) {
            throw ErroApi.naoEncontrado("Feriado");
        }
    }

    /** Feriados da empresa no período, por dia (usado pelo cálculo e pelos lembretes). */
    public Map<LocalDate, String> feriadosEntre(UUID empresaId, LocalDate de, LocalDate ate) {
        Map<LocalDate, String> mapa = new HashMap<>();
        for (int ano = de.getYear(); ano <= ate.getYear(); ano++) {
            FeriadosNacionais.doAno(ano).forEach((d, nome) -> {
                if (!d.isBefore(de) && !d.isAfter(ate)) {
                    mapa.put(d, nome);
                }
            });
        }
        feriados.entre(empresaId, de, ate).forEach(f -> mapa.putIfAbsent(f.data(), f.nome()));
        return mapa;
    }

    /**
     * Calendário de um colaborador: feriados + ausências aprovadas. A ausência prevalece sobre o feriado (para a
     * jornada dá no mesmo; para a folha, o dia conta como férias ou atestado).
     */
    public Calendario doColaborador(UUID empresaId, UUID colaboradorId, LocalDate de, LocalDate ate) {
        Map<LocalDate, DiaEspecial> dias = new HashMap<>();
        feriadosEntre(empresaId, de, ate).forEach((d, nome) -> dias.put(d, DiaEspecial.feriado(nome)));
        for (Ausencia a : ausencias.aprovadasEntre(empresaId, colaboradorId, de, ate)) {
            LocalDate ini = a.inicio().isBefore(de) ? de : a.inicio();
            LocalDate fim = a.fim().isAfter(ate) ? ate : a.fim();
            for (LocalDate d = ini; !d.isAfter(fim); d = d.plusDays(1)) {
                dias.put(d, new DiaEspecial(a.tipo().tipoDia(), descricao(a), a.minutos() == null ? 0 : a.minutos()));
            }
        }
        return Calendario.de(dias);
    }

    /** Atestado é dado de saúde: no espelho aparece só "Atestado", sem o motivo. */
    static String descricao(Ausencia a) {
        return switch (a.tipo()) {
            case FERIAS -> "Férias";
            case ATESTADO -> "Atestado";
            case ABONO -> "Abono: " + a.motivo();
            case LICENCA -> "Licença: " + a.motivo();
        };
    }
}
